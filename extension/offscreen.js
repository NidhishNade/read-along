// Read Along — offscreen document: owns the Kokoro playback queue (survives service-worker sleep),
// fetches WAV clips from the local companion server, prefetches 2 ahead, and reports progress.
const audio = new Audio();
let q = null;           // { sentences, voice, speed, server, gen }
let gen = 0;
let paused = false, pending = null; // pause can arrive while a clip is still being made
const clips = new Map(); // index -> Promise<objectURL>

const send = (msg) => chrome.runtime.sendMessage({ from: "offscreen", ...msg }).catch(() => {});

function clearClips() {
  for (const p of clips.values()) p.then((u) => URL.revokeObjectURL(u), () => {});
  clips.clear();
}

function clip(i) {
  if (!clips.has(i)) {
    const p = (async () => {
      const r = await fetch(q.server + "/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: q.sentences[i], voice: q.voice, speed: q.speed }),
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return URL.createObjectURL(await r.blob());
    })();
    p.catch(() => {});
    clips.set(i, p);
  }
  return clips.get(i);
}

async function playAt(i, g) {
  if (g !== gen) return;
  if (i >= q.sentences.length) { send({ type: "done" }); return; }
  let url;
  try { url = await clip(i); }
  catch (e) { if (g === gen) send({ type: "kerror", index: i, error: e.message || String(e) }); return; }
  if (g !== gen) return;
  if (paused) { pending = { i, g }; return; }
  for (const k of [i + 1, i + 2]) if (k < q.sentences.length) clip(k);   // prefetch → no gaps
  audio.src = url;
  audio.onended = () => {
    const old = clips.get(i); clips.delete(i);
    if (old) old.then((u) => URL.revokeObjectURL(u), () => {});
    playAt(i + 1, g);
  };
  send({ type: "progress", index: i });
  try { await audio.play(); } catch (e) { if (g === gen) send({ type: "kerror", index: i, error: "audio: " + e.message }); }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.target !== "offscreen") return;
  switch (msg.type) {
    case "kplay":
      gen++; paused = false; pending = null; audio.pause(); clearClips();
      q = { sentences: msg.sentences, voice: msg.voice, speed: msg.speed, server: msg.server };
      playAt(msg.index, gen);
      break;
    case "kpause": paused = true; audio.pause(); break;
    case "kresume":
      paused = false;
      if (pending) { const p = pending; pending = null; playAt(p.i, p.g); }
      else audio.play().catch(() => {});
      break;
    case "kstop": gen++; paused = false; pending = null; audio.pause(); audio.removeAttribute("src"); clearClips(); break;
  }
});
