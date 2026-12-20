// Read Along — content script. Finds the learning text, maps sentences to DOM Ranges, highlights the
// current sentence with the CSS Custom Highlight API (never changes the page's DOM), and shows a
// small floating player inside a shadow root.
(() => {
  if (window.__readAlong) return;
  window.__readAlong = true;
  const T = self.ReadAlongText;
  const HL = typeof CSS !== "undefined" && CSS.highlights && typeof Highlight !== "undefined";
  const SKIP = "nav,aside,script,style,noscript,button,select,textarea,input,svg,canvas,iframe,pre,math," +
    "[aria-hidden='true'],[hidden],[role='navigation'],[role='banner'],[role='contentinfo'],[role='complementary']," +
    "[role='dialog'],form,.ra-host";
  // Site furniture that isn't learning content (feedback widgets, help links, version banners).
  const BOILER = /^(did you find this (content|page|article) helpful|was this (page|article) helpful|yes\.?$|no\.?$|get help\.?$|suggest an edit|want to help us improve|\d+ ?(%|percent) found this|verify the version tags|skip to main content|share this|print\.?$)/i;
  let items = [];   // { range, spoken, para }
  let current = -1;

  // ---------- find the readable text ----------
  function pickRoot() {
    let best = null, bestLen = 0;
    for (const el of document.querySelectorAll("article, main, [role='main'], #content, .content, .main-content, .lesson-content")) {
      const len = (el.innerText || "").trim().length;
      if (len > bestLen) { best = el; bestLen = len; }
    }
    return best && bestLen > 200 ? best : document.body;
  }

  const disp = new WeakMap();
  function display(el) {
    if (!disp.has(el)) disp.set(el, getComputedStyle(el).display);
    return disp.get(el);
  }
  function blockOf(node, root) {
    for (let el = node.parentElement; el && el !== root; el = el.parentElement) {
      const d = display(el);
      if (!d.startsWith("inline") && d !== "contents") return el;
    }
    return root;
  }
  const visible = (el) =>
    el.checkVisibility ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : !!el.offsetParent;

  function groups(root) {
    const skip = root === document.body ? SKIP + ",header,footer" : SKIP;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (!n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        if (!p || p.closest(skip) || !visible(p)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const out = []; let cur = null;
    for (let n; (n = walker.nextNode()); ) {
      const b = blockOf(n, root);
      if (!cur || cur.block !== b) { cur = { block: b, nodes: [] }; out.push(cur); }
      cur.nodes.push(n);
    }
    return out;
  }

  // Collapse whitespace while remembering where every character came from.
  function indexText(nodes) {
    let text = ""; const map = []; let space = true;
    for (const node of nodes) {
      const v = node.nodeValue;
      for (let i = 0; i < v.length; i++) {
        const ws = /\s/.test(v[i]);
        if (ws && space) continue;
        text += ws ? " " : v[i]; map.push({ node, offset: i }); space = ws;
      }
    }
    return { text, map };
  }

  function buildItems() {
    const list = [];
    for (const g of groups(pickRoot())) {
      const { text, map } = indexText(g.nodes);
      if (!/[A-Za-z0-9]/.test(text) || BOILER.test(text.trim())) continue;
      let cursor = 0;
      for (const s of T.splitSentences(text)) {
        const spoken = T.ensureEndPunct(T.normalizeForSpeech(s));
        if (!/[A-Za-z0-9]/.test(spoken)) continue;
        let range = null;
        const at = text.indexOf(s, cursor);
        if (at >= 0) {
          cursor = at + s.length;
          const a = map[at], b = map[at + s.length - 1];
          range = document.createRange();
          range.setStart(a.node, a.offset);
          range.setEnd(b.node, b.offset + 1);
        }
        list.push({ range, spoken, para: text.trim() });
      }
    }
    return list;
  }

  function collect(mode) {
    const sel = window.getSelection();
    const selText = sel && !sel.isCollapsed ? sel.toString().trim() : "";
    if (mode === "auto") mode = selText.length > 2 ? "selection" : "page";
    let all = buildItems();
    let startIndex = 0;
    if (mode === "selection") {
      if (!selText) return { raw: "" };
      const r = sel.getRangeAt(0);
      const inSel = all.filter((it) => {
        if (!it.range) return false;
        try {
          return r.comparePoint(it.range.endContainer, it.range.endOffset) !== -1 &&
                 r.comparePoint(it.range.startContainer, it.range.startOffset) !== 1;
        } catch (e) { return false; }
      });
      if (!inSel.length) return { raw: selText };   // selection is in a place we skip → read it plainly
      all = inSel;
      sel.removeAllRanges();                           // so the highlight is visible
    } else if (mode === "screen") {
      const i = all.findIndex((it) => it.range && it.range.getBoundingClientRect().bottom > 60);
      startIndex = Math.max(0, i);
    }
    items = all;
    showBar();
    return { sentences: items.map((it) => it.spoken), startIndex };
  }

  // ---------- highlight ----------
  function ensureStyle() {
    if (document.getElementById("ra-style")) return;
    const s = document.createElement("style");
    s.id = "ra-style";
    s.textContent = "::highlight(ra-current){background-color:#ffd43b;color:#111}" +
      "::highlight(ra-para){background-color:rgba(255,212,59,.16)}";
    (document.head || document.documentElement).appendChild(s);
  }
  function highlight(i, total) {
    current = i;
    const it = items[i];
    setStatus(`${i + 1} / ${total}`);
    if (!it || !it.range || !HL) return;
    ensureStyle();
    CSS.highlights.set("ra-current", new Highlight(it.range));
    const rect = it.range.getBoundingClientRect();
    if (rect.top < 70 || rect.bottom > innerHeight - 130) {
      const el = it.range.startContainer.parentElement;
      if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }
  function clearHighlight() {
    if (HL) { CSS.highlights.delete("ra-current"); CSS.highlights.delete("ra-para"); }
  }

  // Alt+click a sentence to jump there while reading.
  document.addEventListener("click", (e) => {
    if (!e.altKey || !items.length) return;
    const pos = document.caretPositionFromPoint ? document.caretPositionFromPoint(e.clientX, e.clientY) : null;
    const node = pos ? pos.offsetNode : null, off = pos ? pos.offset : 0;
    if (!node) return;
    const i = items.findIndex((it) => { try { return it.range && it.range.isPointInRange(node, off); } catch (_) { return false; } });
    if (i >= 0) { e.preventDefault(); e.stopPropagation(); chrome.runtime.sendMessage({ type: "control", action: "jump", index: i }); }
  }, true);

  // ---------- floating player (shadow DOM so page CSS can't break it) ----------
  let host = null, $ = null;
  function showBar() {
    if (host) { host.style.display = ""; return; }
    host = document.createElement("div");
    host.className = "ra-host";
    host.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:2147483647;";
    // "closed": page scripts get host.shadowRoot === null, so they can't read or click the bar.
    const sh = host.attachShadow({ mode: "closed" });
    sh.innerHTML = `
      <style>
        .bar{font:13px/1.3 system-ui,sans-serif;background:#1f2937;color:#fff;border-radius:14px;padding:8px 10px;
             box-shadow:0 6px 24px rgba(0,0,0,.25);display:flex;gap:6px;align-items:center}
        button{all:unset;cursor:pointer;width:30px;height:30px;display:grid;place-items:center;border-radius:8px;font-size:15px}
        button:hover{background:#374151} button:focus-visible{outline:2px solid #ffd43b}
        .st{min-width:56px;text-align:center;opacity:.85;font-variant-numeric:tabular-nums}
        .panel{display:none;margin-top:8px;max-width:380px;max-height:280px;overflow:auto;background:#fff;color:#111;
               border-radius:12px;padding:12px 14px;box-shadow:0 6px 24px rgba(0,0,0,.25);font:14px/1.5 system-ui,sans-serif;white-space:pre-wrap}
        .panel .row{display:flex;gap:8px;margin-top:8px}
        .panel button{width:auto;height:auto;padding:5px 10px;background:#1f2937;color:#fff;font-size:13px}
        .note{display:none;margin-top:6px;max-width:380px;background:#fff7d6;color:#5c4400;border-radius:10px;padding:8px 10px;font:12px/1.4 system-ui}
      </style>
      <div class="bar" role="toolbar" aria-label="Read Along player">
        <button data-a="prev" title="Previous sentence" aria-label="Previous sentence">⏮</button>
        <button data-a="toggle" title="Pause / resume (Alt+Shift+R)" aria-label="Pause or resume">⏸</button>
        <button data-a="next" title="Next sentence" aria-label="Next sentence">⏭</button>
        <span class="st">…</span>
        <button data-a="explain" title="Explain this paragraph simply (local AI)" aria-label="Explain paragraph">💡</button>
        <button data-a="stop" title="Stop" aria-label="Stop">⏹</button>
      </div>
      <div class="note"></div>
      <div class="panel" aria-live="polite"><div class="txt"></div>
        <div class="row"><button data-a="listen">🔊 Listen</button><button data-a="close">Close</button></div></div>`;
    $ = (s) => sh.querySelector(s);
    sh.addEventListener("click", (e) => {
      const a = e.target.closest("button") && e.target.closest("button").dataset.a;
      if (!a) return;
      if (a === "explain") return explainCurrent();
      if (a === "close") return ($(".panel").style.display = "none");
      if (a === "listen") return chrome.runtime.sendMessage({ type: "speakText", text: $(".txt").textContent });
      chrome.runtime.sendMessage({ type: "control", action: a });
    });
    document.documentElement.appendChild(host);
  }
  const setStatus = (t) => { if ($) $(".st").textContent = t; };
  const setPlaying = (p) => { if ($) $("[data-a=toggle]").textContent = p ? "⏸" : "▶"; };
  function notice(text) {
    showBar(); const n = $(".note"); n.textContent = text; n.style.display = "block";
    setTimeout(() => (n.style.display = "none"), 7000);
  }
  function panel(text) {
    showBar(); $(".txt").textContent = text; $(".panel").style.display = "block";
  }
  async function explainCurrent() {
    const it = items[current] || items[0];
    if (!it) return;
    chrome.runtime.sendMessage({ type: "control", action: "pause" });
    panel("Thinking on your computer (local AI)… the first answer can take about 30 seconds.");
    const res = await chrome.runtime.sendMessage({ type: "explain", text: it.para });
    panel(res && res.text ? res.text : "⚠ " + ((res && res.error) || "No answer"));
  }

  function stopped() {
    clearHighlight(); items = []; current = -1;
    if (host) { $(".panel").style.display === "block" ? setStatus("done") : (host.style.display = "none"); }
    setPlaying(true);
  }

  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    switch (msg.type) {
      case "collect": reply(collect(msg.mode)); return;
      case "highlight": highlight(msg.index, msg.total); setPlaying(true); break;
      case "progress": showBar(); setStatus(`${msg.index + 1} / ${msg.total}`); setPlaying(true); break;
      case "paused": setPlaying(false); break;
      case "resumed": setPlaying(true); break;
      case "stopped": stopped(); break;
      case "notice": notice(msg.text); break;
      case "explainStart": panel("Thinking on your computer (local AI)… the first answer can take about 30 seconds."); break;
      case "explainResult": panel(msg.text || "⚠ " + msg.error); break;
    }
  });
})();
