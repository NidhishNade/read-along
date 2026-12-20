"""Read Along companion server — free, local, open-source voices for the Chrome extension.

Runs Kokoro-82M (Apache-2.0) on http://127.0.0.1:8765 and proxies "explain" requests to a local
Ollama model. Nothing leaves your computer.

  GET  /health                 -> {"ok": true, "kokoro": bool, "ollama": bool}
  GET  /voices                 -> list of voices
  POST /tts      {text, voice, speed, engine, kind} -> audio/wav   engine: kokoro | teacher
  POST /explain  {text, mode, model}        -> {"text": "..."}   mode: explain | glossary | define

The optional "teacher" engine uses Chatterbox Turbo (MIT, Resemble AI) on an NVIDIA GPU for a more expressive,
explaining tone. It clones the chosen Kokoro voice, loads only when there is enough free GPU memory,
and unloads after 5 idle minutes. Without it everything still works with Kokoro.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import sys
import threading
import time
import urllib.request
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import soundfile as sf

# If the voice model is already downloaded, don't contact the internet at all (faster, private).
# (Must run before huggingface_hub is imported, because it reads HF_HUB_OFFLINE at import time.)
_hf_home = os.environ.get("HF_HUB_CACHE") or os.path.join(
    os.environ.get("HF_HOME", os.path.join(os.path.expanduser("~"), ".cache", "huggingface")), "hub")
if os.path.isdir(os.path.join(_hf_home, "models--hexgrad--Kokoro-82M", "snapshots")):
    os.environ.setdefault("HF_HUB_OFFLINE", "1")

VOICES = [
    {"id": "bf_emma", "label": "Emma — British, bright & clear (recommended)", "lang": "en-GB"},
    {"id": "bf_isabella", "label": "Isabella — British, warm", "lang": "en-GB"},
    {"id": "bm_george", "label": "George — British, confident", "lang": "en-GB"},
    {"id": "bm_fable", "label": "Fable — British, lively", "lang": "en-GB"},
    {"id": "bm_lewis", "label": "Lewis — British, calm", "lang": "en-GB"},
    {"id": "af_heart", "label": "Heart — American, energetic", "lang": "en-US"},
    {"id": "af_bella", "label": "Bella — American, upbeat", "lang": "en-US"},
    {"id": "am_michael", "label": "Michael — American, steady", "lang": "en-US"},
]
VOICE_IDS = {v["id"] for v in VOICES}
MAX_CHARS = 2000
SAMPLE_RATE = 24000
OLLAMA = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434")
DEFAULT_MODEL = os.environ.get("READALONG_MODEL", "qwen2.5:7b-instruct")
EXTENSION_ID = os.environ.get("READALONG_EXTENSION_ID", "").strip()
# Trust on first use: the first extension that calls us is remembered here, and every other
# extension is refused after that. Kept outside the repo so it is never committed.
PIN_FILE = Path(os.environ.get("READALONG_PIN_FILE") or Path.home() / ".read-along" / "pinned_extension")
_pin_lock = threading.Lock()
PORT = 8765


def pinned_id() -> str:
    if EXTENSION_ID:
        return EXTENSION_ID
    try:
        return PIN_FILE.read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def pin(ext_id: str) -> bool:
    """Pin ext_id if nothing is pinned yet. Returns True if ext_id is (now) the pinned one."""
    with _pin_lock:
        current = pinned_id()
        if current:
            return current == ext_id
        PIN_FILE.parent.mkdir(parents=True, exist_ok=True)
        PIN_FILE.write_text(ext_id, encoding="utf-8")
        print(f"Pinned to extension {ext_id}. Other extensions are now refused "
              f"(run with --reset-pin to change).", flush=True)
        return True

PROMPTS = {
    "explain": (
        "You are a friendly tutor. Explain the passage below in plain British English for a beginner, "
        "in 3 to 5 short spoken sentences. Keep every key idea; do not add facts that are not in it. "
        "Then write 'Key terms:' and give up to 3 terms from the passage, each with a one-line meaning. "
        "No markdown, no bullet symbols.\n\nPassage:\n{text}"
    ),
    "glossary": (
        "List the technical words or jargon in the passage below (up to 6). For each, give a one-line "
        "plain-English meaning based on the passage, as 'Term: meaning.' on its own line. No markdown."
        "\n\nPassage:\n{text}"
    ),
    "define": (
        "A learner clicked on a word while reading. Give the meaning of WORD as it is used in SENTENCE, "
        "in plain British English, in at most 2 short sentences. If it is a technical or product term, "
        "say what it means in that field. Then add 'Example:' and one short everyday example. "
        "No markdown, do not repeat the question.\n\n{text}"
    ),
}

# ---------- word timings (for word-by-word highlighting) ----------
import re as _re

def _alnum(t: str) -> str:
    return _re.sub(r"[^0-9a-z]", "", t.lower())


def word_starts(text: str, toks: list, total: float, lead: float = 0.05, tail: float = 0.15) -> list:
    """Start time (seconds) of every whitespace-separated word of `text`.
    `toks` = [(token_text, start)] from Kokoro; words it doesn't cover (or all words, when toks is empty, as
    for the Teacher voice) are spread between their neighbours in proportion to their length."""
    words = text.split()
    owner, stream = [], []
    for wi, w in enumerate(words):
        a = _alnum(w)
        stream.append(a)
        owner += [wi] * len(a)
    s = "".join(stream)
    starts = [None] * len(words)
    cur = 0
    for tt, t0 in toks:
        tt = _alnum(tt)
        if not tt or t0 is None:
            continue
        k = s.find(tt, cur, cur + len(tt) + 12)
        if k < 0:
            continue
        if starts[owner[k]] is None:
            starts[owner[k]] = float(t0)
        cur = k + len(tt)
    # fill gaps by length between known anchors
    n = len(words)
    anchors = [(-1, lead)] + [(i, t) for i, t in enumerate(starts) if t is not None] + [(n, max(lead, total - tail))]
    for (ia, ta), (ib, tb) in zip(anchors, anchors[1:]):
        if ib - ia <= 1:
            continue
        span = range(ia + 1, ib)
        wts = [len(words[i]) + 2 for i in span]
        t0 = ta if ia >= 0 else lead
        step_total = max(0.0, tb - t0)
        acc = len(words[ia]) + 2 if ia >= 0 else 0   # the anchor word itself takes time too
        denom = acc + sum(wts)
        run = acc
        for i, w in zip(span, wts):
            starts[i] = t0 + step_total * run / denom
            run += w
    return [round(t, 2) for t in starts]


_pipelines: dict = {}
_lock = threading.Lock()
_cache: "OrderedDict[tuple, bytes]" = OrderedDict()


def pipeline_for(voice: str):
    from kokoro import KPipeline  # imported lazily so /health works while loading

    lang = "b" if voice.startswith("b") else "a"
    if lang not in _pipelines:
        _pipelines[lang] = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
    return _pipelines[lang]


def synthesize(text: str, voice: str, speed: float) -> tuple:
    """Returns (wav bytes, start time of each word)."""
    key = (text, voice, round(speed, 2))
    with _lock:  # Kokoro is not thread-safe; the cache is shared too
        if key in _cache:
            _cache.move_to_end(key)
            return _cache[key]
        pipe = pipeline_for(voice)
        parts, toks, off = [], [], 0.0
        for r in pipe(text, voice=voice, speed=speed):
            if r.audio is None:
                continue
            a = np.asarray(r.audio)
            for t in (getattr(r, "tokens", None) or []):
                if getattr(t, "start_ts", None) is not None:
                    toks.append((t.text, off + t.start_ts))
            parts.append(a)
            off += len(a) / SAMPLE_RATE
        audio = np.concatenate(parts) if parts else np.zeros(SAMPLE_RATE // 4, dtype=np.float32)
        audio = np.concatenate([audio, np.zeros(int(SAMPLE_RATE * 0.12), dtype=np.float32)])  # tiny breath
        buf = io.BytesIO()
        sf.write(buf, audio, SAMPLE_RATE, format="WAV", subtype="PCM_16")
        data = (buf.getvalue(), word_starts(text, toks, len(audio) / SAMPLE_RATE, lead=0.0, tail=0.12))
        _cache[key] = data
        if len(_cache) > 200:
            _cache.popitem(last=False)
        return data


# ---------- optional "teacher" engine (Chatterbox Turbo, GPU) ----------
TEACHER_MIN_FREE_GB = 3.5
TEACHER_IDLE_UNLOAD_S = 300
REF_TEXT = ("Welcome back. Today we're going to look at how this works, step by step, "
            "and why it matters so much when you design an application.")
_teacher = {"model": None, "last": 0.0, "status": "not loaded"}
_teacher_lock = threading.Lock()
_gpu_busy = threading.Event()   # set while the local AI is answering, so the GPU is shared politely


def _gpu_free_bytes() -> int:
    """Free GPU memory as the driver sees it. On Windows torch.cuda.mem_get_info() over-reports (it said 2.9 GB
    free on a full 8 GB card), which let the teacher load on top of the local AI and spill into slow shared memory."""
    try:
        import subprocess
        out = subprocess.run(["nvidia-smi", "--query-gpu=memory.free", "--format=csv,noheader,nounits", "-i", "0"],
                             capture_output=True, text=True, timeout=5,
                             creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout.strip()
        return int(out.splitlines()[0]) * 2**20
    except Exception:
        import torch
        return torch.cuda.mem_get_info()[0]


def _teacher_available() -> str:
    try:
        import torch
        if not torch.cuda.is_available():
            return "no NVIDIA GPU"
        free = _gpu_free_bytes()
        if _teacher["model"] is None and free < TEACHER_MIN_FREE_GB * 2**30:
            return (f"only {free / 2**30:.1f} GB GPU memory free (needs {TEACHER_MIN_FREE_GB}); close other GPU apps, "
                    f"or allow it to unload the local AI in ⚙")
        from chatterbox import tts_turbo  # noqa: F401
        if not os.path.isdir(os.path.join(_hf_home, "models--ResembleAI--chatterbox-turbo", "snapshots")):
            return "the Teacher voice is not downloaded yet: run  python companion/server.py --get-teacher  once (about 4 GB, free)"
        return ""
    except ImportError:
        return "Chatterbox is not installed (pip install chatterbox-tts>=0.1.5)"
    except Exception as e:
        return f"GPU check failed: {e}"


_last_free = [0.0]


def _free_gpu_from_ollama() -> list:
    """The local AI and the teacher voice don't both fit in a typical 8 GB GPU: with both loaded the teacher
    runs at ~2x real time instead of ~0.9x. Only if the user switched on "free GPU memory" in the widget,
    and only when free GPU memory is below the teacher's need, ask Ollama to unload its models (they reload
    by themselves on the next Explain / word meaning). Checked at most every 30 s. Returns what was unloaded."""
    if time.time() - _last_free[0] < 30 or _gpu_busy.is_set():
        return []
    _last_free[0] = time.time()
    try:
        if _gpu_free_bytes() >= TEACHER_MIN_FREE_GB * 2**30:
            return []
    except Exception:
        return []
    done = []
    try:
        with urllib.request.urlopen(f"{OLLAMA}/api/ps", timeout=2) as r:
            models = [m["name"] for m in json.loads(r.read()).get("models", [])]
        for name in models:
            body = json.dumps({"model": name, "keep_alive": 0}).encode()
            urllib.request.urlopen(urllib.request.Request(f"{OLLAMA}/api/generate", data=body,
                                   headers={"Content-Type": "application/json"}), timeout=10).read()
            print(f"Unloaded {name} from the GPU to make room for the teacher voice.", flush=True)
            done.append(name)
    except Exception:
        pass
    for _ in range(20):   # Ollama frees memory a moment after it answers; wait so the teacher loads into real GPU memory
        if not done or _gpu_free_bytes() >= TEACHER_MIN_FREE_GB * 2**30:
            break
        time.sleep(0.5)
    return done


def _ref_wav(voice: str) -> str:
    """A short clip of the Kokoro voice for Chatterbox to copy, so the Teacher keeps the same accent."""
    d = Path.home() / ".read-along" / "refs"
    d.mkdir(parents=True, exist_ok=True)
    f = d / f"{voice}.wav"
    if not f.exists():
        f.write_bytes(synthesize(REF_TEXT, voice, 1.0)[0])
    return str(f)


def _speech_span(audio: np.ndarray, sr: int) -> tuple:
    """(start, end) in seconds of the speech in a clip, ignoring silence at the edges."""
    fr = max(1, int(sr * 0.02))
    n = len(audio) // fr
    if n == 0:
        return 0.0, len(audio) / sr
    e = np.sqrt(np.mean(audio[: n * fr].reshape(n, fr) ** 2, axis=1))
    on = np.flatnonzero(e > max(0.008, float(np.percentile(e, 60)) * 0.12))
    return (on[0] * 0.02, (on[-1] + 1) * 0.02) if len(on) else (0.0, len(audio) / sr)


def teacher_word_starts(text: str, voice: str, audio: np.ndarray, sr: int) -> list:
    """Chatterbox Turbo gives no word timings. Borrow Kokoro's rhythm for the same sentence (cheap, and
    cached) and stretch it onto the Teacher's speech: median error ~0.1 s vs ~0.14 s for a length guess."""
    t_lead, t_end = _speech_span(audio, sr)
    try:
        kwav, kstarts = synthesize(text, voice, 1.0)
        ka, ksr = sf.read(io.BytesIO(kwav), dtype="float32")
        k_lead, k_end = _speech_span(ka, ksr)
        scale = (t_end - t_lead) / max(k_end - k_lead, 1e-3)
        return [round(max(0.0, t_lead + (t - k_lead) * scale), 2) for t in kstarts]
    except Exception:
        return word_starts(text, [], len(audio) / sr, lead=t_lead, tail=len(audio) / sr - t_end)


def teacher_tts(text: str, voice: str, kind: str, free_gpu: bool = False, freed: list | None = None) -> tuple:
    key = ("teacher", text, voice, kind)
    with _lock:
        if key in _cache:
            _cache.move_to_end(key)
            return _cache[key]
    ref = _ref_wav(voice)
    if free_gpu and freed is not None:
        freed.extend(_free_gpu_from_ollama())
    with _teacher_lock:
        if _gpu_busy.is_set():
            raise RuntimeError("GPU busy with the local AI")
        if _teacher["model"] is None:
            why = _teacher_available()
            if why:
                _teacher["status"] = why
                raise RuntimeError(why)
            from chatterbox.tts_turbo import ChatterboxTurboTTS
            _teacher["status"] = "loading"
            _teacher["model"] = ChatterboxTurboTTS.from_pretrained(device="cuda")
            _teacher["ref"] = None
            _teacher["status"] = "ready"
        m = _teacher["model"]
        _teacher["last"] = time.time()
        expected = max(0.6, len(text) / 15.0)   # seconds at a normal speaking rate
        if _teacher.get("ref") != ref:          # copy the voice once, not on every sentence
            m.prepare_conditionals(ref)
            _teacher["ref"] = ref
        for attempt in range(2):
            wav = m.generate(text, temperature=0.8)
            audio = wav.squeeze(0).cpu().numpy()
            dur = len(audio) / m.sr
            if 0.5 * expected <= dur <= 2.0 * expected:   # catches skipped or invented words
                break
        else:
            raise RuntimeError(f"teacher clip length looked wrong ({dur:.1f}s for {len(text)} chars)")
        _teacher["last"] = time.time()
    audio = np.concatenate([audio, np.zeros(int(m.sr * 0.08), dtype=np.float32)])
    buf = io.BytesIO()
    sf.write(buf, audio, m.sr, format="WAV", subtype="PCM_16")
    data = (buf.getvalue(), teacher_word_starts(text, voice, audio, m.sr))
    with _lock:
        _cache[key] = data
        if len(_cache) > 200:
            _cache.popitem(last=False)
    return data


def _unload_idle_teacher():
    while True:
        time.sleep(30)
        with _teacher_lock:
            if _teacher["model"] is not None and time.time() - _teacher["last"] > TEACHER_IDLE_UNLOAD_S:
                _teacher["model"] = None
                _teacher["status"] = "unloaded (idle)"
                try:
                    import torch
                    torch.cuda.empty_cache()
                except Exception:
                    pass
                print("Teacher voice unloaded after 5 idle minutes.", flush=True)


def ollama_generate(prompt: str, model: str) -> str:
    body = json.dumps({"model": model, "prompt": prompt, "stream": False,
                       "options": {"temperature": 0.2}}).encode()
    req = urllib.request.Request(f"{OLLAMA}/api/generate", data=body,
                                 headers={"Content-Type": "application/json"})
    _gpu_busy.set()
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return json.loads(r.read())["response"].strip()
    finally:
        _gpu_busy.clear()


def ollama_up() -> bool:
    try:
        urllib.request.urlopen(f"{OLLAMA}/api/tags", timeout=2)
        return True
    except Exception:
        return False


class Handler(BaseHTTPRequestHandler):
    server_version = "ReadAlong/1.0"

    def _origin_ok(self) -> bool:
        """Only the extension (or local tools with no Origin, e.g. the eval script) may call us.

        * Websites are refused by Origin, so a page can't burn your CPU or reach Ollama through us.
        * Host must be 127.0.0.1/localhost, which blocks DNS-rebinding tricks.
        * We send no CORS headers: the extension's host_permissions don't need them.
        """
        host = (self.headers.get("Host") or "").lower()
        if host not in {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}:
            return False
        origin = self.headers.get("Origin")
        if origin is None:
            return True
        prefix = "chrome-extension://"
        if not origin.startswith(prefix):
            return False
        ext_id = origin[len(prefix):].strip("/")
        if not ext_id.isalpha() or len(ext_id) != 32:  # real extension IDs are 32 letters a-p
            return False
        return pin(ext_id)

    def _send(self, code: int, body: bytes, ctype: str = "application/json"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        if getattr(self, "_words", None) is not None:
            self.send_header("X-ReadAlong-Words", ",".join(f"{t:.2f}" for t in self._words))
            self._words = None
        if getattr(self, "_freed", ""):
            self.send_header("X-ReadAlong-Unloaded", self._freed)
            self._freed = ""
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code: int, obj):
        self._send(code, json.dumps(obj).encode())

    def do_OPTIONS(self):
        self._json(403, {"error": "preflight not supported"})

    def do_GET(self):
        if not self._origin_ok():
            return self._json(403, {"error": "origin not allowed"})
        if self.path == "/health":
            return self._json(200, {"ok": True, "kokoro": True, "ollama": ollama_up(), "model": DEFAULT_MODEL,
                                    "teacher": _teacher["status"]})
        if self.path == "/voices":
            return self._json(200, VOICES)
        self._json(404, {"error": "not found"})

    def do_POST(self):
        if not self._origin_ok():
            return self._json(403, {"error": "origin not allowed"})
        try:
            length = int(self.headers.get("Content-Length", 0))
            if length > 64_000:
                return self._json(413, {"error": "too large"})
            data = json.loads(self.rfile.read(length) or b"{}")
            text = str(data.get("text", "")).strip()[:MAX_CHARS]
            if not text:
                return self._json(400, {"error": "text required"})
            if self.path == "/tts":
                voice = data.get("voice", "bf_emma")
                voice = voice if voice in VOICE_IDS else "bf_emma"
                speed = min(max(float(data.get("speed", 1.05)), 0.6), 1.6)
                if data.get("engine") == "teacher":
                    try:
                        freed: list = []
                        wav, self._words = teacher_tts(text, voice, str(data.get("kind", "")), bool(data.get("free_gpu")), freed)
                        self._freed = ",".join(freed)
                        return self._send(200, wav, "audio/wav")
                    except Exception as e:
                        return self._json(503, {"error": f"teacher voice unavailable: {e}"})
                wav, self._words = synthesize(text, voice, speed)
                return self._send(200, wav, "audio/wav")
            if self.path == "/explain":
                mode = data.get("mode", "explain")
                prompt = PROMPTS.get(mode, PROMPTS["explain"]).format(text=text)
                model = str(data.get("model") or DEFAULT_MODEL)
                return self._json(200, {"text": ollama_generate(prompt, model)})
            self._json(404, {"error": "not found"})
        except Exception as e:  # keep the server alive, report the problem
            self._json(500, {"error": f"{type(e).__name__}: {e}"})

    def log_message(self, fmt, *args):
        pass  # quiet


def main():
    ap = argparse.ArgumentParser(description="Read Along companion server")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--get-teacher", action="store_true", help="download the free Teacher voice (Chatterbox Turbo, ~4 GB) and exit")
    ap.add_argument("--no-warmup", action="store_true")
    ap.add_argument("--reset-pin", action="store_true",
                    help="forget the pinned extension; the next extension to connect gets pinned")
    args = ap.parse_args()
    if args.get_teacher:
        import subprocess
        print("Downloading the Teacher voice (Chatterbox Turbo, MIT licence, ~4 GB, no account needed)...")
        code = ("from huggingface_hub import snapshot_download; snapshot_download('ResembleAI/chatterbox-turbo', "
                "allow_patterns=['*.safetensors', '*.json', '*.txt', '*.pt', '*.model'])")
        rc = subprocess.run([sys.executable, "-c", code], env={**os.environ, "HF_HUB_OFFLINE": "0"}).returncode
        print("Done. Restart the companion and pick Teacher in the widget." if rc == 0 else "Download failed.")
        sys.exit(rc)
    global PORT
    PORT = args.port
    if args.reset_pin and PIN_FILE.exists():
        PIN_FILE.unlink()
        print("Pinned extension forgotten.", flush=True)
    pid = pinned_id()
    print(f"Pinned extension: {pid}" if pid else "No extension pinned yet: the first one to connect will be.",
          flush=True)
    if not args.no_warmup:
        print("Loading Kokoro voice model (first run downloads ~330 MB)...", flush=True)
        synthesize("Ready.", "bf_emma", 1.0)
    threading.Thread(target=_unload_idle_teacher, daemon=True).start()
    srv = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Read Along companion ready on http://127.0.0.1:{args.port}  (Ctrl+C to stop)", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
