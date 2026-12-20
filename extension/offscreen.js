// Read Along — offscreen document: owns the audio queue (survives service-worker sleep), fetches WAV
// clips from the local companion server, prefetches ahead, plays teacher-style pauses between parts,
// and reports progress.
//
// Engines: "kokoro" (fast, local) and "teacher" (Chatterbox on the GPU, more expressive). The teacher
// voice is made one clip at a time ahead of playback and starts once enough is buffered; if a clip is
// still more than 1 s late, that sentence is read by Kokoro, and after 3 such misses in 20 sentences the
// session drops to Kokoro.
const audio = new Audio();
audio.preservesPitch = true;
let q = null;           // { engine, sentences, pace, voice, voice2, speed, server, freeGpu }
let lessonKey = "";     // same lesson + voices → teacher clips are kept when you skip around
let lastEnd = null;     // { i, at, wait } → measures unplanned silence between sentences
let gapTimer = null;    // pause between sentences (silence, not baked into audio → skip/pause still work)
let gen = 0;
let paused = false, pending = null; // pause can arrive while a clip is still being made
const clips = new Map();   // Kokoro: index -> Promise<objectURL>
const tclips = new Map();  // Teacher: index -> { p: Promise<objectURL>, url, failed }
let teacherOn = false, teacherBusy = false, playIdx = 0, misses = [];
const retried = new Set();
// Word-by-word highlight: watch the playing clip's clock and report each new word (times are in clip seconds,
// so they stay right at any playback speed).
let word = null;
setInterval(() => {
  if (!word || !word.times || audio.paused) return;
  const t = audio.currentTime + 0.04;
  let w = word.last < 0 ? 0 : word.last;
  while (w + 1 < word.times.length && word.times[w + 1] <= t) w++;
  if (word.times[w] > t) return;
  if (w !== word.last) { word.last = w; send({ type: "word", index: word.i, w }); }
}, 40);

const send = (msg) => chrome.runtime.sendMessage({ from: "offscreen", ...msg }).catch(() => {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function revokeAll(map) {
  for (const v of map.values()) {
    const p = v && v.p ? v.p : v;
    p.then((u) => URL.revokeObjectURL(u), () => {});
  }
  map.clear();
}
function clearClips() { revokeAll(clips); revokeAll(tclips); }

const pace = (i) => (q.pace && q.pace[i]) || { g: i ? 150 : 0, r: 1, alt: false };
const voiceFor = (i) => (pace(i).alt ? q.voice2 : q.voice);
function clearGap() { if (gapTimer) { clearTimeout(gapTimer); gapTimer = null; } }

async function fetchWav(body, info) {
  const r = await fetch(q.server + "/tts", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!r.ok) {
    let why = "HTTP " + r.status;
    try { why = (await r.json()).error || why; } catch (_) {}
    const e = new Error(why); e.status = r.status; throw e;
  }
  const blob = await r.blob();
  if (info) {
    info.dur = Math.max(0, blob.size - 44) / 48000;   // 24 kHz, 16-bit mono WAV
    info.unloaded = r.headers.get("X-ReadAlong-Unloaded") || "";
    const w = r.headers.get("X-ReadAlong-Words");
    info.words = w ? w.split(",").map(Number) : null;   // start time of each spoken word
  }
  return URL.createObjectURL(blob);
}

function clip(i) {
  if (!clips.has(i)) {
    const info = {};
    const p = fetchWav({ text: q.sentences[i], voice: voiceFor(i), speed: q.speed * pace(i).r }, info);
    p.catch(() => {});
    p.info = info;
    clips.set(i, p);
  }
  return clips.get(i);
}

// ---------- teacher voice: made one GPU clip at a time, ahead of playback ----------
// On most GPUs it is slower than real time, so it "prepares then plays": it measures its own speed and
// starts only when enough audio is ready to reach the end without stopping (buffer by time, not count).
let started = false;
const stats = { gen: 0, dur: 0, chars: 0, seen: 0 };
const rtf = () => (stats.dur > 3 ? stats.gen / stats.dur : 1.3);         // seconds of work per second of audio
const cps = () => (stats.dur > 3 ? stats.chars / stats.dur : 15);       // characters spoken per second
async function teacherFill(g) {
  if (teacherBusy) return;
  teacherBusy = true;
  try {
    while (g === gen && teacherOn) {
      let j = -1;
      for (let k = playIdx; k < Math.min(q.sentences.length, playIdx + 80); k++) if (!tclips.has(k)) { j = k; break; }
      if (j < 0) { await sleep(300); continue; }
      const t = { url: null, failed: false, dur: 0 };
      const t0 = performance.now();
      t.p = fetchWav({ engine: "teacher", text: q.sentences[j], voice: voiceFor(j), kind: pace(j).r < 1 ? "h" : "",
                       free_gpu: !!q.freeGpu }, t);
      tclips.set(j, t);
      try {
        t.url = await t.p;
        if (t.unloaded) send({ type: "notice", text: `Freed GPU memory for the Teacher voice by unloading ${t.unloaded} (it reloads by itself for Explain and word meanings).` });
        const took = (performance.now() - t0) / 1000;
        // ignore cache hits and the very first clip (it includes loading the model)
        if (took > 0.3 && stats.seen++ > 0) { stats.gen += took; stats.dur += t.dur; stats.chars += q.sentences[j].length; }
      } catch (e) {
        if (e.status === 503) { t.failed = true; teacherOff(String(e.message).replace(/^teacher voice unavailable: /, "")); return; }
        // any other one-off error (GPU busy, odd clip): try once more, then let Kokoro read that sentence
        if (!retried.has(j)) { retried.add(j); tclips.delete(j); await sleep(500); } else t.failed = true;
      }
    }
  } finally {
    teacherBusy = false;
    if (teacherOn && g !== gen) teacherFill(gen);   // a skip started a new run while this one was waiting
  }
}
function teacherOff(why) {
  if (!teacherOn) return;
  teacherOn = false;
  send({ type: "notice", text: `Teacher voice switched off: ${why}. Carrying on with Kokoro.` });
}
// Seconds of ready audio from i onwards, and an estimate of the audio still to be made.
function buffer(i) {
  let ready = 0, k = i;
  for (; k < q.sentences.length; k++) {
    const t = tclips.get(k);
    if (t && t.failed) { ready += q.sentences[k].length / cps() + pace(k).g / 1000; continue; }   // Kokoro reads it
    if (!t || !t.url) break;
    ready += t.dur + pace(k).g / 1000;
  }
  let todo = 0;
  for (let m = k; m < q.sentences.length; m++) todo += q.sentences[m].length / cps();
  return { ready, todo };
}
async function waitUntilReady(i, g) {
  for (;;) {
    if (g !== gen || !teacherOn) return;
    const { ready, todo } = buffer(i);
    const need = todo <= 0 ? 0 : Math.max(Math.min(20, todo), todo * (rtf() - 0.9) * 1.2 + 10);   // keep ≥ 20 s ahead
    if (ready >= need) return;
    send({ type: "preparing", index: i, eta: Math.round((need - ready) * rtf()) });
    await sleep(1000);
  }
}

// Returns { url, rate } for sentence i, from the teacher if it is ready in time, otherwise Kokoro.
async function source(i, g) {
  if (teacherOn) {
    if (!started) { await waitUntilReady(i, g); started = true; }
    const t = tclips.get(i);
    if (t && !t.url && !t.failed) await Promise.race([t.p.catch(() => {}), sleep(1000)]);
    if (g !== gen) return null;
    if (t && t.url) { record(true); return { url: t.url, rate: q.speed * pace(i).r, src: "teacher", words: t.words }; }
    record(false);
  }
  const url = await clip(i);
  return { url, rate: 1, src: "kokoro", words: (clips.get(i) && clips.get(i).info || {}).words };
}
function record(ok) {
  misses.push(!ok);
  if (misses.length > 20) misses.shift();
  if (misses.filter(Boolean).length >= 3) teacherOff("it can't keep up on this computer right now");
}

async function playAt(i, g) {
  if (g !== gen) return;
  if (i >= q.sentences.length) { send({ type: "done" }); return; }
  playIdx = i;
  if (teacherOn) teacherFill(g);
  let src;
  try { src = await source(i, g); }
  catch (e) { if (g === gen) send({ type: "kerror", index: i, error: e.message || String(e) }); return; }
  if (!src || g !== gen) return;
  if (paused) { pending = { i, g }; return; }
  if (!teacherOn) { for (const k of [i + 1, i + 2, i + 3]) if (k < q.sentences.length) clip(k); }   // Kokoro prefetch → no gaps
  else if (i + 1 < q.sentences.length && !(tclips.get(i + 1) || {}).url) clip(i + 1);   // ready-made fill-in if the teacher runs late
  audio.src = src.url;
  audio.playbackRate = src.rate;
  word = { i, times: src.words || null, last: -1 };
  audio.onended = () => {
    const old = clips.get(i); clips.delete(i);     // teacher clips are kept for skipping back
    if (old) old.then((u) => URL.revokeObjectURL(u), () => {});
    const wait = i + 1 < q.sentences.length ? pace(i + 1).g : 0;
    lastEnd = { i, at: performance.now(), wait };
    gapTimer = setTimeout(() => { gapTimer = null; playAt(i + 1, g); }, wait);
  };
  const lag = lastEnd && lastEnd.i === i - 1 ? Math.round(performance.now() - lastEnd.at - lastEnd.wait) : null;
  lastEnd = null;
  send({ type: "progress", index: i, src: src.src, lag });
  try { await audio.play(); } catch (e) { if (g === gen) send({ type: "kerror", index: i, error: "audio: " + e.message }); }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.target !== "offscreen") return;
  switch (msg.type) {
    case "kplay":
    {
      gen++; paused = false; pending = null; clearGap(); audio.pause(); lastEnd = null;
      const key = [msg.engine, msg.voice, msg.voice2, msg.sentences.length, msg.sentences[0], msg.sentences.at(-1)].join("|");
      const same = key === lessonKey && msg.engine === "teacher";
      lessonKey = key;
      revokeAll(clips);
      if (!same) { revokeAll(tclips); retried.clear(); Object.assign(stats, { gen: 0, dur: 0, chars: 0, seen: 0 }); }
      q = { engine: msg.engine || "kokoro", sentences: msg.sentences, pace: msg.pace, voice: msg.voice,
            voice2: msg.voice2 || msg.voice, speed: msg.speed, server: msg.server, freeGpu: !!msg.freeGpu };
      teacherOn = q.engine === "teacher"; misses = []; playIdx = msg.index;
      // skipping within a lesson whose clip is already made: play at once, no new "preparing" wait
      started = same && !!(tclips.get(msg.index) || {}).url;
      playAt(msg.index, gen);
    }
      break;
    case "kpause": paused = true; audio.pause(); break;
    case "kresume":
      paused = false;
      if (pending) { const p = pending; pending = null; playAt(p.i, p.g); }
      else if (!gapTimer && !audio.ended) audio.play().catch(() => {});   // in a pause gap: the timer carries on
      break;
    case "kstop": gen++; paused = false; pending = null; clearGap(); audio.pause(); audio.removeAttribute("src"); clearClips(); lessonKey = ""; break;
  }
});
