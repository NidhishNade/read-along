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
const DEFAULTS = { engine: "kokoro", voice: "bf_emma", speed: 1.05, chromeVoice: "", server: "http://127.0.0.1:8765" };
const $ = (id) => document.getElementById(id);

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
  const showEngine = () => { const k = $("engine").value === "kokoro"; $("voiceWrap").hidden = !k; $("chromeVoiceWrap").hidden = k; };
  showEngine();

  $("engine").onchange = () => { chrome.storage.sync.set({ engine: $("engine").value }); showEngine(); };
  $("voice").onchange = () => chrome.storage.sync.set({ voice: $("voice").value });
  $("chromeVoice").onchange = () => chrome.storage.sync.set({ chromeVoice: $("chromeVoice").value });
  $("speed").oninput = () => { $("speedVal").textContent = "×" + $("speed").value; };
  $("speed").onchange = () => chrome.storage.sync.set({ speed: +$("speed").value });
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
