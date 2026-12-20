// Read Along — service worker. Routes messages, owns chrome.tts (built-in voices),
// and keeps only small state in chrome.storage.session (the worker can be killed when idle).
importScripts("lib/text.js");
const T = self.ReadAlongText;

const DEFAULTS = {
  engine: "kokoro",          // "kokoro" (local open-source voice) | "chrome" (built-in voices)
  voice: "bf_emma",
  speed: 1.05,
  chromeVoice: "",
  server: "http://127.0.0.1:8765",
  model: "qwen2.5:7b-instruct",
};

const settings = async () => ({ ...DEFAULTS, ...(await chrome.storage.sync.get(null)) });
const getState = async () => (await chrome.storage.session.get("st")).st || null;
async function setState(st) {
  if (st) await chrome.storage.session.set({ st });
  else await chrome.storage.session.remove("st");
  const lite = st ? { index: st.index, total: st.sentences.length, playing: st.playing, engine: st.engine } : null;
  chrome.runtime.sendMessage({ type: "stateChanged", st: lite }).catch(() => {});
}
// Serialise read-modify-write of state so progress updates can't undo a pause.
let chain = Promise.resolve();
function mutate(fn) {
  const p = chain.then(async () => {
    const st = await getState();
    if (!st) return null;
    await fn(st);
    await setState(st);
    return st;
  });
  chain = p.catch(() => {});
  return p;
}
const toTab = (tabId, msg) => chrome.tabs.sendMessage(tabId, msg).catch(() => {});
const toOffscreen = (msg) => chrome.runtime.sendMessage({ target: "offscreen", ...msg }).catch(() => {});

function toSpoken(text) {
  return T.splitSentences(text)
    .map((s) => T.ensureEndPunct(T.normalizeForSpeech(s)))
    .filter((s) => /[A-Za-z0-9]/.test(s));
}

// ---------- offscreen document (plays Kokoro audio, immune to page CSP) ----------
async function hasOffscreen() {
  const ctx = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  return ctx.length > 0;
}
let creating = null;
async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  if (!creating) {
    creating = chrome.offscreen
      .createDocument({ url: "offscreen.html", reasons: ["AUDIO_PLAYBACK"], justification: "Play read-aloud audio" })
      .finally(() => (creating = null));
  }
  await creating;
}

// ---------- built-in Chrome voices ----------
let ttsGen = 0;
async function pickChromeVoice(s) {
  if (s.chromeVoice) return s.chromeVoice;
  const voices = await chrome.tts.getVoices();
  const v =
    voices.find((v) => /UK English Female/i.test(v.voiceName)) ||
    voices.find((v) => /Sonia|Libby|Ryan|Hazel|George/i.test(v.voiceName) && /en-GB/i.test(v.lang || "")) ||
    voices.find((v) => /en-GB/i.test(v.lang || "")) ||
    voices.find((v) => /^en/i.test(v.lang || ""));
  return v ? v.voiceName : undefined;
}
async function chromeSpeak(st, i) {
  const s = await settings();
  const voiceName = await pickChromeVoice(s);
  const gen = ++ttsGen;
  const speakOne = (idx) => {
    if (gen !== ttsGen) return;
    if (idx >= st.sentences.length) return finish(true);
    onProgress(idx);
    chrome.tts.speak(st.sentences[idx], {
      voiceName, lang: voiceName ? undefined : "en-GB", rate: s.speed, enqueue: false,
      onEvent: (ev) => {
        if (gen !== ttsGen) return;
        if (ev.type === "end" || ev.type === "error") speakOne(idx + 1);
      },
    });
  };
  speakOne(i);
}

// ---------- playback control ----------
async function playFrom(st, i) {
  st.index = Math.max(0, Math.min(i, st.sentences.length - 1));
  st.playing = true;
  delete st.fresh;
  await setState(st);
  if (st.engine === "kokoro") {
    ttsGen++; chrome.tts.stop();
    const s = await settings();
    await ensureOffscreen();
    toOffscreen({ type: "kplay", sentences: st.sentences, index: st.index, voice: s.voice, speed: s.speed, server: s.server });
  } else {
    toOffscreen({ type: "kstop" });
    chromeSpeak(st, st.index);
  }
}

async function start(tabId, mode, fallbackText) {
  await stopAll();
  let sentences = [], startIndex = 0, highlight = false;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["lib/text.js", "content.js"] });
    const res = await chrome.tabs.sendMessage(tabId, { type: "collect", mode });
    if (res && res.sentences && res.sentences.length) {
      sentences = res.sentences; startIndex = res.startIndex || 0; highlight = true;
    } else if (res && res.raw) sentences = toSpoken(res.raw);
  } catch (e) { /* PDF viewer, chrome:// pages, web store: cannot inject */ }
  if (!sentences.length && fallbackText) { sentences = toSpoken(fallbackText); highlight = false; }
  if (!sentences.length) return { ok: false, error: "Nothing to read here. Select some text and right-click → Read aloud." };
  const s = await settings();
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const url = tab && tab.url ? tab.url.split("#")[0] : "";
  const st = { tabId, sentences, index: startIndex, engine: s.engine, playing: true, highlight, url };
  await playFrom(st, startIndex);
  return { ok: true };
}

async function onProgress(index) {
  const st = await mutate((s) => { s.index = index; });
  if (!st) return;
  if (st.highlight) toTab(st.tabId, { type: "highlight", index, total: st.sentences.length });
  else toTab(st.tabId, { type: "progress", index, total: st.sentences.length });
}

// natural=true: the text ran to its end. If it was an explanation read over a lesson,
// go back to that lesson, paused on the same sentence, instead of ending everything.
async function finish(natural = false) {
  const st = await getState();
  if (natural && st && st.resume) {
    const back = { ...st.resume, playing: false, fresh: true }; // fresh: play must restart the clip
    silence();
    await setState(back);
    toTab(back.tabId, { type: "paused" });
    if (back.highlight) toTab(back.tabId, { type: "highlight", index: back.index, total: back.sentences.length });
    else toTab(back.tabId, { type: "progress", index: back.index, total: back.sentences.length });
    return;
  }
  if (st) toTab(st.tabId, { type: "stopped" });
  await setState(null);
}

function silence() {
  ttsGen++; chrome.tts.stop();
  toOffscreen({ type: "kstop" });
}

async function stopAll() {
  silence();
  await finish();
}

// The lesson an explanation should return to (or null if nothing is being read).
function lessonOf(st) {
  if (!st) return null;
  if (st.resume) return st.resume;
  const { tabId, sentences, index, highlight, url, engine } = st;
  return { tabId, sentences, index, highlight, url, engine };
}

async function control(action, index) {
  const st = await getState();
  if (!st) return;
  if (action === "stop") return stopAll();
  if (action === "next") return playFrom(st, st.index + 1);
  if (action === "prev") return playFrom(st, st.index - 1);
  // Alt+click while an explanation plays: go back to the lesson at the clicked sentence.
  if (action === "jump") return playFrom(st.resume ? { ...st.resume } : st, index);
  if (action === "pause" || (action === "toggle" && st.playing)) {
    if (st.playing) {
      await mutate((s) => { s.playing = false; });
      if (st.engine === "kokoro") toOffscreen({ type: "kpause" });
      else { ttsGen++; chrome.tts.stop(); }
      toTab(st.tabId, { type: "paused" });
    }
    return;
  }
  if (action === "toggle") {
    if (st.engine === "kokoro" && !st.fresh && (await hasOffscreen())) {
      await mutate((s) => { s.playing = true; });
      toOffscreen({ type: "kresume" });
      toTab(st.tabId, { type: "resumed" });
    } else {
      await playFrom(st, st.index);
      toTab(st.tabId, { type: "resumed" });
    }
  }
}

// Companion server could not be reached → keep going with the built-in voice.
async function fallbackToChrome(index, error) {
  const st = await getState();
  if (!st) return;
  st.engine = "chrome";
  await setState(st);
  toTab(st.tabId, { type: "notice", text: "Local voice server not running — using Chrome's built-in voice. (" + error + ")" });
  chromeSpeak(st, index);
}

async function explain(text, mode = "explain") {
  const s = await settings();
  try {
    const r = await fetch(s.server + "/explain", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 2000), mode, model: s.model }),
    });
    const j = await r.json();
    return r.ok ? { text: j.text } : { error: j.error || "HTTP " + r.status };
  } catch (e) {
    return { error: "Local AI not reachable. Start the companion server (see README)." };
  }
}

// ---------- wiring ----------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target === "offscreen") return; // not for us
  (async () => {
    if (msg.from === "offscreen") {
      if (msg.type === "progress") await onProgress(msg.index);
      else if (msg.type === "done") await finish(true);
      else if (msg.type === "kerror") await fallbackToChrome(msg.index, msg.error);
      return;
    }
    switch (msg.type) {
      case "start": return start(msg.tabId, msg.mode, msg.text);
      case "control": return control(msg.action, msg.index);
      case "speakText": {   // read text with no highlight (e.g. an explanation)
        const tabId = msg.tabId || (sender.tab && sender.tab.id);
        // Keep the lesson being read on this tab, so we can return to it afterwards.
        const old = await getState();
        const resume = old && old.tabId === tabId ? lessonOf(old) : null;
        if (resume) silence(); else await stopAll();
        const s = await settings();
        const st = { tabId, sentences: toSpoken(msg.text), index: 0, engine: s.engine, playing: true, highlight: false, resume };
        if (st.sentences.length) await playFrom(st, 0);
        return { ok: true };
      }
      case "explain": return explain(msg.text, msg.mode);
      case "getState": {
        const st = await getState();
        return st ? { index: st.index, total: st.sentences.length, playing: st.playing, engine: st.engine } : null;
      }
    }
  })().then(sendResponse, (e) => sendResponse({ ok: false, error: String(e) }));
  return true;
});

// Closing or leaving the page stops reading it.
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const st = await getState();
  if (st && st.tabId === tabId) stopAll();
});
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (!info.url) return;
  const st = await getState();
  const page = st && (st.highlight ? st : st.resume);
  // Ignore in-page "#section" jumps; stop only when the page itself changes.
  if (st && st.tabId === tabId && page && page.url && info.url.split("#")[0] !== page.url) stopAll();
});

// Alt+Shift+R: pause/resume the tab being read; on any other tab, start reading that tab.
chrome.commands.onCommand.addListener(onHotkey);
async function onHotkey(command, tab) {
  if (command !== "toggle-read") return;
  const t = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  const st = await getState();
  if (st && (!t || st.tabId === t.id)) return control("toggle");
  if (t) start(t.id, "auto");
}

// Speed or voice changed in the popup while reading: replay the current sentence with it.
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== "sync" || !(changes.speed || changes.voice || changes.chromeVoice)) return;
  const st = await getState();
  if (st && st.playing) playFrom(st, st.index);
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: "ra-selection", title: "Read aloud: selection", contexts: ["selection"] });
    chrome.contextMenus.create({ id: "ra-explain", title: "Explain simply (local AI) and read it", contexts: ["selection"] });
    chrome.contextMenus.create({ id: "ra-page", title: "Read aloud: whole page", contexts: ["page"] });
    chrome.contextMenus.create({ id: "ra-screen", title: "Read aloud: from top of screen", contexts: ["page"] });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab) return;
  if (info.menuItemId === "ra-selection") start(tab.id, "selection", info.selectionText);
  else if (info.menuItemId === "ra-page") start(tab.id, "page");
  else if (info.menuItemId === "ra-screen") start(tab.id, "screen");
  else if (info.menuItemId === "ra-explain") {
    let shown = false;
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["lib/text.js", "content.js"] });
      await chrome.tabs.sendMessage(tab.id, { type: "explainStart" });
      shown = true;
    } catch (e) {}
    const res = await explain(info.selectionText || "");
    if (shown) toTab(tab.id, { type: "explainResult", ...res });
    else if (res.text) {
      const s = await settings();
      await stopAll();
      await playFrom({ tabId: tab.id, sentences: toSpoken(res.text), index: 0, engine: s.engine, playing: true, highlight: false }, 0);
    }
  }
});
