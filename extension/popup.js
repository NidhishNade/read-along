const KOKORO_VOICES = [
  ["bf_emma", "Emma — British, bright & clear"],
  ["bf_isabella", "Isabella — British, warm"],
  ["bm_george", "George — British, confident"],
  ["bm_fable", "Fable — British, lively"],
  ["bm_lewis", "Lewis — British, calm"],
  ["af_heart", "Heart — American, energetic"],
  ["af_bella", "Bella — American, upbeat"],
  ["am_michael", "Michael — American, steady"],
];
const DEFAULTS = { engine: "kokoro", voice: "bf_emma", partner: true, speed: 1.05, chromeVoice: "", server: "http://127.0.0.1:8765" };
const $ = (id) => document.getElementById(id);
const SAMPLE = "Hi! Let's learn this together. A case type is a template for a piece of work, like a loan application.";

// ---------- voice preview ----------
let previewAudio = null;
function stopPreview() {
  if (previewAudio) { previewAudio.pause(); URL.revokeObjectURL(previewAudio.src); previewAudio = null; }
  chrome.tts.stop();
  for (const b of ["previewK", "previewC"]) $(b).textContent = "▶ Preview";
}
function chromePreview(btn, voiceName) {
  btn.textContent = "■ Stop";
  chrome.tts.speak(SAMPLE, {
    voiceName: voiceName || undefined, lang: voiceName ? undefined : "en-GB", rate: +$("speed").value,
    onEvent: (e) => { if (["end", "interrupted", "cancelled", "error"].includes(e.type)) btn.textContent = "▶ Preview"; },
  });
}
async function kokoroPreview(btn, server) {
  btn.textContent = "… loading";
  try {
    const r = await fetch(server + "/tts", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ text: SAMPLE, voice: $("voice").value, speed: +$("speed").value }),
    });
    if (!r.ok) throw new Error("tts " + r.status);
    const a = new Audio(URL.createObjectURL(await r.blob()));
    previewAudio = a;
    a.onended = stopPreview;
    btn.textContent = "■ Stop";
    await a.play();
  } catch (e) {
    btn.textContent = "▶ Preview";
    btn.title = "Voice server is off, so this voice can't be previewed. Start it (README, step 2).";
  }
}

async function activeTabId() {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  return t && t.id;
}
async function startRead(mode) {
  const tabId = await activeTabId();
  const res = await chrome.runtime.sendMessage({ type: "start", tabId, mode });
  if (res && !res.ok && res.error) alert(res.error);
  else window.close();
}

(async () => {
  const s = { ...DEFAULTS, ...(await chrome.storage.sync.get(null)) };
  for (const [id, label] of KOKORO_VOICES) $("voice").add(new Option(label, id));
  const voices = (await chrome.tts.getVoices()).filter((v) => /^en/i.test(v.lang || ""));
  $("chromeVoice").add(new Option("Automatic (best UK English)", ""));
  for (const v of voices) $("chromeVoice").add(new Option(`${v.voiceName} (${v.lang})`, v.voiceName));

  $("engine").value = s.engine; $("voice").value = s.voice; $("chromeVoice").value = s.chromeVoice;
  $("speed").value = s.speed; $("speedVal").textContent = "×" + s.speed;
  $("partner").checked = s.partner;
  $("partner").onchange = () => chrome.storage.sync.set({ partner: $("partner").checked });
  const showEngine = () => { const k = $("engine").value === "kokoro"; $("voiceWrap").hidden = !k; $("partnerWrap").hidden = !k; $("chromeVoiceWrap").hidden = k; };
  showEngine();

  $("engine").onchange = () => { chrome.storage.sync.set({ engine: $("engine").value }); showEngine(); };
  $("voice").onchange = () => chrome.storage.sync.set({ voice: $("voice").value });
  $("chromeVoice").onchange = () => chrome.storage.sync.set({ chromeVoice: $("chromeVoice").value });
  $("speed").oninput = () => { $("speedVal").textContent = "×" + $("speed").value; };
  $("speed").onchange = () => chrome.storage.sync.set({ speed: +$("speed").value });
  $("previewK").onclick = (e) => {
    e.preventDefault();
    if ($("previewK").textContent !== "▶ Preview") return stopPreview();
    stopPreview(); kokoroPreview($("previewK"), s.server);
  };
  $("previewC").onclick = (e) => {
    e.preventDefault();
    if ($("previewC").textContent !== "▶ Preview") return stopPreview();
    stopPreview(); chromePreview($("previewC"), $("chromeVoice").value);
  };
  $("voice").addEventListener("change", stopPreview);
  $("chromeVoice").addEventListener("change", stopPreview);
  $("readAuto").onclick = () => startRead("auto");
  $("readScreen").onclick = () => startRead("screen");
  $("toggle").onclick = () => chrome.runtime.sendMessage({ type: "control", action: "toggle" });
  $("stop").onclick = () => chrome.runtime.sendMessage({ type: "control", action: "stop" });

  try {
    const h = await (await fetch(s.server + "/health", { signal: AbortSignal.timeout(2000) })).json();
    $("status").innerHTML = `<span class="dot ok"></span>voice server on${h.ollama ? " · AI on" : ""}`;
  } catch (e) {
    $("status").innerHTML = `<span class="dot bad"></span>voice server off`;
    $("status").title = "Start the voice server (see README, step 2) for the natural Kokoro voice. Until then Chrome's built-in voice is used.";
  }
})();
