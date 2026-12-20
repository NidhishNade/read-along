"""Overseer clarity + gist evaluation.

For each sample: speak it with the companion server (same path the extension uses) -> transcribe with
faster-whisper -> word error rate vs the spoken text, speaking rate (words/min), and a local-LLM judge
(Ollama) that rates whether a learner could get the gist from the transcript (1-10).

Run with a Python that has faster-whisper installed:
  python eval/clarity_eval.py --voices bf_emma,bm_george,af_heart --judge gemma4:12b
"""
from __future__ import annotations

import argparse
import io
import json
import re
import subprocess
import time
import urllib.request
import wave
from pathlib import Path

HERE = Path(__file__).parent
NUM = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six",
       "7": "seven", "8": "eight", "9": "nine", "10": "ten"}


def spoken_form(text: str) -> str:
    """Apply the extension's own normaliser (extension/lib/text.js) so we test what is actually spoken."""
    js = ("const T=require('./extension/lib/text.js');const t=require('fs').readFileSync(0,'utf8');"
          "process.stdout.write(T.splitSentences(t).map(s=>T.ensureEndPunct(T.normalizeForSpeech(s))).join(' '))")
    return subprocess.run(["node", "-e", js], input=text, capture_output=True, text=True, encoding="utf-8",
                          cwd=HERE.parent, check=True).stdout


def norm_words(s: str) -> list[str]:
    s = s.lower().replace("%", " percent").replace("&", " and ").replace("-", " ")
    s = re.sub(r"[^a-z0-9' ]+", " ", s)
    return [NUM.get(w, w) for w in s.split()]


def wer(ref: list[str], hyp: list[str]) -> float:
    d = list(range(len(hyp) + 1))
    for i, r in enumerate(ref, 1):
        prev, d[0] = d[0], i
        for j, h in enumerate(hyp, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (r != h))
    return d[len(hyp)] / max(1, len(ref))


def tts(server: str, text: str, voice: str, speed: float) -> bytes:
    req = urllib.request.Request(f"{server}/tts", data=json.dumps({"text": text, "voice": voice, "speed": speed}).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=300) as r:
        return r.read()


def judge(model: str, original: str, heard: str) -> tuple[int, str]:
    prompt = (
        "You are checking a text-to-speech reader for learners. ORIGINAL is the text on the page. HEARD is an "
        "automatic transcript of the audio. Rate 1-10 how well a learner who only HEARD this would get the gist: "
        "the key words, each sentence's meaning, and the overall idea. Ignore punctuation/capitalisation and tiny "
        "spelling differences of names. Penalise missing or wrong key terms, dropped clauses, or garbled meaning.\n"
        'Reply ONLY with JSON: {"score": <1-10>, "reason": "<one sentence>"}\n\n'
        f"ORIGINAL:\n{original}\n\nHEARD:\n{heard}\n")
    body = json.dumps({"model": model, "prompt": prompt, "stream": False, "format": "json", "think": False,
                       "options": {"temperature": 0}}).encode()
    for attempt in range(3):  # first call may 500 while the model loads
        try:
            req = urllib.request.Request("http://127.0.0.1:11434/api/generate", data=body,
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=600) as r:
                out = json.loads(json.loads(r.read())["response"])
            break
        except Exception:
            if attempt == 2:
                raise
            time.sleep(10)
    return int(out.get("score", 0)), str(out.get("reason", ""))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", default="http://127.0.0.1:8765")
    ap.add_argument("--voices", default="bf_emma,bm_george,af_heart")
    ap.add_argument("--speed", type=float, default=1.05)
    ap.add_argument("--judge", default="gemma4:12b")
    ap.add_argument("--whisper", default="small.en")
    args = ap.parse_args()

    from faster_whisper import WhisperModel
    asr = WhisperModel(args.whisper, device="cpu", compute_type="int8")
    samples = json.loads((HERE / "samples.json").read_text(encoding="utf-8"))
    audio_dir = HERE / "audio"; audio_dir.mkdir(exist_ok=True)
    rows, summary = [], {}

    for voice in args.voices.split(","):
        scores, wers, rates = [], [], []
        for s in samples:
            spoken = spoken_form(s["text"])
            t0 = time.time()
            wav = tts(args.server, spoken, voice, args.speed)
            synth = time.time() - t0
            path = audio_dir / f"{voice}_{s['id']}.wav"; path.write_bytes(wav)
            with wave.open(io.BytesIO(wav)) as w:
                secs = w.getnframes() / w.getframerate()
            segs, _ = asr.transcribe(str(path), language="en", beam_size=5)
            heard = " ".join(x.text.strip() for x in segs)
            ref = norm_words(spoken)
            e = wer(ref, norm_words(heard))
            wpm = len(ref) / (secs / 60)
            score, reason = judge(args.judge, s["text"], heard)
            scores.append(score); wers.append(e); rates.append(wpm)
            rows.append((voice, s["id"], score, e, wpm, synth, reason, heard))
            print(f"{voice:10} {s['id']:14} gist {score}/10  WER {e:5.1%}  {wpm:4.0f} wpm  synth {synth:4.1f}s  | {reason}", flush=True)
        summary[voice] = (sum(scores) / len(scores), min(scores), sum(wers) / len(wers), sum(rates) / len(rates))

    lines = ["# Read Along — clarity & gist report", "",
             f"Judge: `{args.judge}` (local Ollama) · ASR: faster-whisper `{args.whisper}` · speed ×{args.speed}", "",
             "Pass bar: mean gist ≥ 9, every sample ≥ 8, mean WER ≤ 8 %, rate 150–185 wpm.", "",
             "| Voice | Mean gist | Min gist | Mean WER | Words/min | Pass |", "|---|---|---|---|---|---|"]
    for v, (mg, mn, mw, r) in summary.items():
        ok = mg >= 9 and mn >= 8 and mw <= 0.08 and 150 <= r <= 185
        lines.append(f"| {v} | {mg:.1f} | {mn} | {mw:.1%} | {r:.0f} | {'✅' if ok else '❌'} |")
    lines += ["", "## Per sample", "", "| Voice | Sample | Gist | WER | wpm | Judge reason |", "|---|---|---|---|---|---|"]
    for v, sid, sc, e, r, _, reason, _ in rows:
        lines.append(f"| {v} | {sid} | {sc} | {e:.1%} | {r:.0f} | {reason.replace('|', '/')} |")
    lines += ["", "## What the listener heard (transcripts)", ""]
    for v, sid, *_, heard in rows:
        lines.append(f"- **{v} / {sid}:** {heard}")
    (HERE / "report.md").write_text("\n".join(lines), encoding="utf-8")
    print("\nWrote eval/report.md")


if __name__ == "__main__":
    main()
