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
  const BOILER = /^(did you find this (content|page|article) helpful|was this (page|article) helpful|yes\.?$|no\.?$|get help\.?$|suggest an edit|want to help us improve|\d+ ?(%|percent) found this|verify the version tags|skip to main content|share this|print\.?$|this (topic|module) is available in the following|progress is not calculated)/i;
  const ARCHIVED = /\b(is|has been) (now )?archived\b[^.]*no longer (being )?(updated|maintained)|^progress is not calculated/i;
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

  // ---------- page structure (so the voice can pause and announce like a teacher) ----------
  const NOTE_RE = /(^|[\s_-])(note|tip|callout|important|warning|caution|alert|admonition|info-?box|hint)([\s_-]|$)/i;
  const LABEL = { tip: "Tip.", hint: "Tip.", important: "Important.", warning: "Important.", caution: "Important." };
  function kindOf(block, root) {
    const h = block.closest("h1,h2,h3,h4,h5,h6,[role='heading']");
    if (h && root.contains(h)) {
      const lvl = /^H\d$/.test(h.tagName) ? +h.tagName[1] : +(h.getAttribute("aria-level") || 2);
      return { k: "h", lvl };
    }
    for (let el = block, n = 0; el && el !== root && n < 6; el = el.parentElement, n++) {
      const cls = (typeof el.className === "string" ? el.className : "") + " " + (el.getAttribute("role") || "");
      const m = el.tagName === "BLOCKQUOTE" ? [, , "note"] : cls.match(NOTE_RE);
      if (m || el.getAttribute("role") === "note") return { k: "note", label: LABEL[(m && m[2] || "").toLowerCase()] || "Note." };
    }
    const li = block.closest("li");
    if (li && root.contains(li)) {
      const ordered = li.parentElement && li.parentElement.tagName === "OL";
      const pos = ordered ? [...li.parentElement.children].filter((c) => c.tagName === "LI").indexOf(li) + 1 : 0;
      return { k: "li", pos };
    }
    if (block.closest("td,th")) return { k: "cell" };
    return { k: "p" };
  }
  // Collapsed accordions / closed tabs we can't read without changing the page.
  function collapsedCount(root) {
    let n = root.querySelectorAll("details:not([open])").length;
    for (const b of root.querySelectorAll("[aria-expanded='false'][aria-controls]")) {
      if (b.closest("nav,header,footer,[role='menu'],[role='menubar'],[role='navigation']") || b.hasAttribute("aria-haspopup")) continue;
      const panel = document.getElementById(b.getAttribute("aria-controls"));
      if (panel && root.contains(panel) && panel.textContent.trim().length > 40) n++;   // a hidden part with real text
    }
    return n;
  }

  function buildItems() {
    const list = [];
    const root = pickRoot();
    let grp = 0;
    for (const g of groups(root)) {
      const { text, map } = indexText(g.nodes);
      if (!/[A-Za-z0-9]/.test(text) || BOILER.test(text.trim()) || (ARCHIVED.test(text) && text.length < 400)) continue;
      const kind = kindOf(g.block, root);
      grp++;
      let cursor = 0, first = true;
      for (const s of T.splitSentences(text)) {
        let spoken = T.ensureEndPunct(T.normalizeForSpeech(s));
        if (!/[A-Za-z0-9]/.test(spoken)) continue;
        if (first && kind.k === "li" && kind.pos) spoken = `Step ${kind.pos}. ${spoken}`;
        if (first && kind.k === "note" && !/^(note|tip|important|warning|caution|remember|hint)\b/i.test(spoken)) spoken = `${kind.label} ${spoken}`;
        first = false;
        let range = null;
        const at = text.indexOf(s, cursor);
        if (at >= 0) {
          cursor = at + s.length;
          const a = map[at], b = map[at + s.length - 1];   // (at is reused for word mapping)
          range = document.createRange();
          range.setStart(a.node, a.offset);
          range.setEnd(b.node, b.offset + 1);
        }
        list.push({ range, spoken, para: text.trim(), k: kind.k, lvl: kind.lvl, grp, src: range ? { text, map, at, len: s.length } : null });
      }
    }
    addPictureText(list, root, () => ++grp);
    list.collapsed = collapsedCount(root);
    return list;
  }

  // ---------- text hidden inside pictures (Pega's H5P "click the + icons" hotspot images) ----------
  // The hotspot text isn't in the picture's pixels: it is in the page's H5P settings. Read it exactly,
  // right where the picture is, as "Point 1. …", "Point 2. …".
  function h5pContents() {
    if (h5pContents.v) return h5pContents.v;   // cache only a found result (the page may still be loading)
    try {
      const el = document.querySelector("script[data-drupal-selector='drupal-settings-json']");
      const j = el && JSON.parse(el.textContent);
      h5pContents.v = (j && j.h5p && j.h5p.H5PIntegration && j.h5p.H5PIntegration.contents) || null;
    } catch (e) { /* not a Drupal/H5P page */ }
    return h5pContents.v || null;
  }
  function htmlChunks(html) {
    const d = new DOMParser().parseFromString(String(html).replace(/<\/(p|li|div|h\d|td|br)\s*>|<br\s*\/?>/gi, "$&\n"), "text/html");
    return (d.body.textContent || "").split("\n").map((t) => t.replace(/\s+/g, " ").trim()).filter((t) => /[A-Za-z0-9]/.test(t))
      .map((t) => T.ensureEndPunct(t));
  }
  function hotspotTexts(el) {
    const c = h5pContents();
    const d = c && c["cid-" + el.getAttribute("data-content-id")];
    if (!d || !/^H5P\.ImageHotspots/.test(d.library || "")) return null;
    let j; try { j = JSON.parse(d.jsonContent); } catch (e) { return null; }
    const spots = (j.hotspots || []).map((h) => {
      const parts = h.header ? [T.ensureEndPunct(String(h.header).trim())] : [];
      for (const it of h.content || []) if (/^H5P\.(Text|AdvancedText)/.test(it.library || "") && it.params && it.params.text) parts.push(...htmlChunks(it.params.text));
      return parts.join(" ");
    }).filter((t) => /[A-Za-z0-9]/.test(t));
    return spots.length ? spots : null;
  }
  function addPictureText(list, root, nextGrp) {
    for (const el of root.querySelectorAll("iframe[data-content-id], .h5p-content[data-content-id]")) {
      if (!visible(el)) continue;
      const spots = hotspotTexts(el);
      if (!spots) continue;
      const add = [{ range: null, el, k: "h", lvl: 4, grp: nextGrp(), para: "",   // a section start: "next section" stops here
        spoken: `This picture has ${spots.length} point${spots.length > 1 ? "s" : ""} to explore.` }];
      spots.forEach((t, n) => {
        const grp = nextGrp(); let first = true;
        for (const s of T.splitSentences(t)) {
          let spoken = T.ensureEndPunct(T.normalizeForSpeech(s));
          if (!/[A-Za-z0-9]/.test(spoken)) continue;
          if (first) spoken = `Point ${n + 1}. ${spoken}`;
          first = false;
          add.push({ range: null, el, k: "li", grp, para: t, spoken });
        }
      });
      let at = list.findIndex((it) => it.range && (el.compareDocumentPosition(it.range.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (at < 0) at = list.length;
      list.splice(at, 0, ...add);
    }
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
    if (mode === "page" && all.collapsed > 0)
      notice(`This lesson has ${all.collapsed} collapsed part${all.collapsed > 1 ? "s" : ""}. Open them first if you want them read too.`);
    return {
      sentences: items.map((it) => it.spoken), startIndex, kinds: items.map((it) => it.k + (it.lvl || "")),
      collapsed: all.collapsed || 0,
      pace: T.pacing(items.map((it) => ({ k: it.k, lvl: it.lvl, grp: it.grp }))),
    };
  }

  // ---------- highlight ----------
  function ensureStyle() {
    if (document.getElementById("ra-style")) return;
    const s = document.createElement("style");
    s.id = "ra-style";
    s.textContent = "::highlight(ra-current){background-color:#ffd43b;color:#111}" +
      "::highlight(ra-sent){background-color:rgba(255,212,59,.32);color:inherit}" +
      "::highlight(ra-word){background-color:#ffc21a;color:#111;text-decoration:underline 2px #b45309}" +
      "::highlight(ra-para){background-color:rgba(255,212,59,.16)}";
    (document.head || document.documentElement).appendChild(s);
  }
  function highlight(i, total) {
    current = i;
    const it = items[i];
    setStatus(`${i + 1} / ${total}`);
    ring(it && !it.range ? it.el : null);
    if (HL) { CSS.highlights.delete("ra-sent"); CSS.highlights.delete("ra-word"); }
    if (!it || !it.range || !HL) { if (HL) CSS.highlights.delete("ra-current"); return; }
    ensureStyle();
    // once word timings are flowing, start each sentence in its light colour (no strong-then-light flicker)
    CSS.highlights.set(wordMode ? "ra-sent" : "ra-current", new Highlight(it.range));
    if (wordMode) CSS.highlights.delete("ra-current");
    const rect = it.range.getBoundingClientRect();
    if (rect.top < 70 || rect.bottom > innerHeight - 130) {
      const el = it.range.startContainer.parentElement;
      if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }
  function clearHighlight() {
    if (HL) for (const n of ["ra-current", "ra-sent", "ra-word", "ra-para"]) CSS.highlights.delete(n);
    ring(null);
  }

  // ---------- word by word ----------
  // The voice reads a cleaned-up sentence ("plus" for "+", "Step 2." added…), so match each spoken word to
  // the word on the page; words the page doesn't have keep the previous word lit.
  let wordMode = false;
  const wnorm = (w) => w.toLowerCase().replace(/[^0-9a-z]/g, "");
  function wordMap(it) {
    if (it.wm !== undefined) return it.wm;
    it.wm = null;
    if (!it.src) return null;
    const { text, at, len } = it.src;
    const page = [], re = /\S+/g, seg = text.slice(at, at + len);
    for (let m; (m = re.exec(seg)); ) page.push({ n: wnorm(m[0]), a: at + m.index, b: at + m.index + m[0].length - 1 });
    const sp = it.spoken.split(/\s+/).filter(Boolean).map(wnorm);
    const to = new Array(sp.length).fill(-1);
    let p = 0;
    for (let j = 0; j < sp.length; j++) {
      if (!sp[j]) continue;
      const look = sp[j].length <= 3 ? 2 : 5;   // short words ("a", "the") repeat: don't jump far ahead for them
      for (let k = p; k < Math.min(page.length, p + look); k++) if (page[k].n && page[k].n === sp[j]) { to[j] = k; p = k + 1; break; }
    }
    // spoken words with no exact match ("plus" for "+", "for example" for "e.g.") share the page words between matches
    let lastJ = -1, lastP = -1;
    for (let j = 0; j <= sp.length; j++) {
      if (j < sp.length && to[j] < 0) continue;
      const nextP = j < sp.length ? to[j] : page.length, gapJ = j - lastJ - 1, gapP = nextP - lastP - 1;
      if (gapJ > 0 && gapP > 0) for (let g = 0; g < gapJ; g++) to[lastJ + 1 + g] = lastP + 1 + Math.min(gapP - 1, Math.floor(g * gapP / gapJ));
      lastJ = j; lastP = nextP;
    }
    it.wm = { to, page };
    return it.wm;
  }
  function wordHighlight(i, w) {
    if (i !== current || !HL) return;
    const it = items[i], wm = it && it.range && wordMap(it);
    const k = wm ? wm.to[w] : -1;
    if (k == null || k < 0) return;
    const pw = wm.page[k], a = it.src.map[pw.a], b = it.src.map[pw.b];
    if (!a || !b) return;
    try {
      const r = document.createRange();
      r.setStart(a.node, a.offset); r.setEnd(b.node, b.offset + 1);
      ensureStyle();
      CSS.highlights.delete("ra-current");
      CSS.highlights.set("ra-sent", new Highlight(it.range));
      CSS.highlights.set("ra-word", new Highlight(r));
      wordMode = true;
    } catch (e) { /* page changed under us */ }
  }

  // A ring around the picture whose hidden text is being read (drawn in our own layer, page untouched).
  let ringEl = null, ringFor = null;
  function placeRing() {
    if (!ringEl || !ringFor) return;
    const r = ringFor.getBoundingClientRect();
    Object.assign(ringEl.style, { display: "block", left: r.left - 4 + "px", top: r.top - 4 + "px", width: r.width + 8 + "px", height: r.height + 8 + "px" });
  }
  let ringTimer = null;
  function ring(el) {
    const sameAsBefore = el && ringFor === el;
    ringFor = el;
    if (!ringEl && sh) ringEl = sh.querySelector(".ring");
    if (!ringEl) return;
    if (!el) { ringEl.style.display = "none"; clearInterval(ringTimer); ringTimer = null; return; }
    // content above may still be loading and push the picture down, so keep the ring on it
    if (!ringTimer) ringTimer = setInterval(placeRing, 250);
    const show = () => {
      if (ringFor !== el) return;
      const r = el.getBoundingClientRect();
      if (r.top < 60 || r.top > innerHeight - 200) el.scrollIntoView({ block: r.height > innerHeight - 180 ? "start" : "center", behavior: "instant" });
      placeRing();
    };
    if (!sameAsBefore) { show(); setTimeout(show, 800); }   // again once late-loading content above has settled
    else placeRing();                                         // later points: don't fight a reader who scrolled away
  }
  addEventListener("scroll", placeRing, { passive: true, capture: true });
  addEventListener("resize", placeRing, { passive: true });

  // Alt+click a sentence to jump there while reading.
  document.addEventListener("click", (e) => {
    if (!e.altKey || !items.length) return;
    const pos = document.caretPositionFromPoint ? document.caretPositionFromPoint(e.clientX, e.clientY) : null;
    const node = pos ? pos.offsetNode : null, off = pos ? pos.offset : 0;
    if (!node) return;
    const i = items.findIndex((it) => { try { return it.range && it.range.isPointInRange(node, off); } catch (_) { return false; } });
    if (i >= 0) { e.preventDefault(); e.stopPropagation(); chrome.runtime.sendMessage({ type: "control", action: "jump", index: i }); }
  }, true);

  // ---------- floating widget (closed shadow DOM: page CSS can't break it, page scripts can't read it) ----------
  let host = null, $ = null, sh = null;
  let active = false, playing = false, total = 0, minimised = false;
  const KV = T.KOKORO_VOICES;
  const CSS_W = `
    :host{all:initial}
    *{box-sizing:border-box}
    .card{position:fixed;width:330px;font:13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#e5e7eb;
      background:rgba(17,24,39,.94);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.08);border-radius:18px;
      box-shadow:0 12px 40px rgba(0,0,0,.35);overflow:hidden;user-select:none}
    .head{display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:grab;background:rgba(255,255,255,.03)}
    .head:active{cursor:grabbing}
    .grip{opacity:.45;letter-spacing:-2px}
    .title{font-weight:650;color:#fff;flex:1}
    .dot{width:8px;height:8px;border-radius:50%;background:#6b7280}
    .dot.ok{background:#22c55e}.dot.bad{background:#ef4444}
    .ib{all:unset;cursor:pointer;width:26px;height:26px;display:grid;place-items:center;border-radius:8px;color:#d1d5db;font-size:14px}
    .ib:hover{background:rgba(255,255,255,.08)} .ib:focus-visible{outline:2px solid #ffd43b}
    .body{padding:4px 14px 14px;display:grid;gap:10px}
    .now{min-height:36px;color:#cbd5e1;font-size:12.5px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .bar{height:4px;background:rgba(255,255,255,.1);border-radius:4px;overflow:hidden;cursor:pointer}
    .fill{height:100%;width:0;background:linear-gradient(90deg,#ffd43b,#fb923c);transition:width .25s}
    .meta{display:flex;justify-content:space-between;font-size:11px;color:#9ca3af;font-variant-numeric:tabular-nums}
    .ctl{display:flex;justify-content:center;align-items:center;gap:6px}
    .cb{all:unset;cursor:pointer;width:36px;height:36px;display:grid;place-items:center;border-radius:12px;font-size:15px;color:#e5e7eb}
    .cb:hover{background:rgba(255,255,255,.08)} .cb:focus-visible,.play:focus-visible{outline:2px solid #ffd43b}
    .play{all:unset;cursor:pointer;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;font-size:19px;
      background:#ffd43b;color:#111;box-shadow:0 4px 14px rgba(255,212,59,.35)}
    .play:hover{filter:brightness(1.05)}
    .row{display:flex;gap:6px;align-items:center}
    select{all:unset;flex:1;min-width:0;background:rgba(255,255,255,.07);border-radius:9px;padding:6px 9px;font-size:12px;cursor:pointer;color:#e5e7eb}
    select option{background:#1f2937;color:#e5e7eb}
    .chips{display:flex;gap:4px}
    .chip{all:unset;cursor:pointer;padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.07);font-size:11.5px;font-variant-numeric:tabular-nums}
    .chip.on{background:#ffd43b;color:#111;font-weight:600}
    .tg{display:flex;align-items:center;gap:7px;font-size:12px;color:#cbd5e1;cursor:pointer}
    .tg input{accent-color:#ffd43b}
    .pill{all:unset;cursor:pointer;padding:5px 10px;border-radius:9px;background:rgba(255,255,255,.07);font-size:12px}
    .pill:hover{background:rgba(255,255,255,.13)}
    .more{display:grid;gap:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.07)}
    .more[hidden]{display:none}
    .hint{font-size:11px;color:#9ca3af}
    .min .body{display:none}
    .min{width:auto}
    .mini{display:none}
    .min .mini{display:flex}
    .min .full{display:none}
    .panel,.note,.bubble{position:fixed;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;border-radius:14px;
      box-shadow:0 10px 32px rgba(0,0,0,.28);display:none}
    .panel{width:360px;max-height:300px;overflow:auto;background:#fff;color:#111;padding:12px 14px;white-space:pre-wrap}
    .panel .pr{display:flex;gap:8px;margin-top:10px}
    .panel button,.bubble button{all:unset;cursor:pointer;padding:5px 10px;border-radius:8px;background:#1f2937;color:#fff;font-size:12.5px}
    .note{max-width:330px;background:#fff7d6;color:#5c4400;padding:8px 11px;font-size:12px}
    .bubble{max-width:320px;background:#fff;color:#111;padding:10px 12px;border:1px solid #e5e7eb;z-index:2}
    .bubble b{font-size:15px}
    .bubble .m{margin:4px 0 8px;white-space:pre-wrap}
    .bubble .br{display:flex;gap:6px}
    .ring{position:fixed;display:none;pointer-events:none;border:3px solid #ffd43b;border-radius:12px;
      box-shadow:0 0 0 5px rgba(255,212,59,.22)}`;

  function showBar() {
    if (host) { host.style.display = ""; return; }
    host = document.createElement("div");
    host.className = "ra-host";
    host.style.cssText = "position:fixed;inset:0 auto auto 0;width:0;height:0;z-index:2147483647;";
    // "closed": page scripts get host.shadowRoot === null, so they can't read or click the widget.
    sh = host.attachShadow({ mode: "closed" });
    sh.innerHTML = `<style>${CSS_W}</style>
      <div class="ring" aria-hidden="true"></div>
      <div class="card" role="region" aria-label="Read Along player">
        <div class="head" title="Drag to move">
          <span class="grip">⋮⋮</span><span class="title">Read Along</span>
          <span class="mini"><button class="ib" data-a="toggle" aria-label="Play or pause">▶</button></span>
          <span class="dot" title="checking voice server…"></span>
          <button class="ib" data-a="min" title="Minimise" aria-label="Minimise">–</button>
          <button class="ib" data-a="close" title="Close (stops reading)" aria-label="Close">✕</button>
        </div>
        <div class="body">
          <div class="now">Press play to read this page, or select text first to read just that.</div>
          <div class="bar" title="Click to jump"><div class="fill"></div></div>
          <div class="meta"><span class="pos">ready</span><span class="eng"></span></div>
          <div class="ctl">
            <button class="cb" data-a="prevSec" title="Previous section" aria-label="Previous section">⏮</button>
            <button class="cb" data-a="prev" title="Previous line" aria-label="Previous line">↶</button>
            <button class="play" data-a="toggle" title="Play / pause (Alt+Shift+R)" aria-label="Play or pause">▶</button>
            <button class="cb" data-a="next" title="Skip line" aria-label="Skip line">↷</button>
            <button class="cb" data-a="nextSec" title="Next section" aria-label="Next section">⏭</button>
          </div>
          <div class="row">
            <button class="pill" data-a="screen" title="Start from the top of what you can see">From here</button>
            <button class="pill" data-a="explain" title="Explain the current paragraph simply (local AI)">💡 Explain</button>
            <button class="pill" data-a="stop" title="Stop">⏹ Stop</button>
            <button class="ib" data-a="more" title="Voice & settings" aria-label="Settings" style="margin-left:auto">⚙</button>
          </div>
          <div class="more" hidden>
            <div class="row"><select class="engine" aria-label="Voice engine">
              <option value="kokoro">Kokoro (natural, local)</option>
              <option value="teacher">Teacher (expressive, GPU)</option>
              <option value="chrome">Chrome built-in</option></select></div>
            <div class="row"><select class="voice" aria-label="Voice"></select>
              <button class="pill" data-a="preview" title="Hear this voice">▶ Try</button></div>
            <div class="row"><span class="hint" style="min-width:42px">Speed</span><div class="chips">
              ${[0.9, 1, 1.05, 1.15, 1.3].map((v) => `<button class="chip" data-speed="${v}">×${v}</button>`).join("")}</div></div>
            <label class="tg"><input type="checkbox" class="partner"> Second voice for headings &amp; notes</label>
            <label class="tg"><input type="checkbox" class="tap"> Click any word for its meaning</label>
            <label class="tg gpu"><input type="checkbox" class="freegpu"> Teacher may unload the local AI from the GPU when memory is short</label>
            <div class="hint">Double-click a word for its meaning · Alt+click a sentence to jump there.</div>
          </div>
        </div>
      </div>
      <div class="note"></div>
      <div class="panel" aria-live="polite"><div class="txt"></div>
        <div class="pr"><button data-a="listen">🔊 Listen</button><button data-a="closePanel">Close</button></div></div>
      <div class="bubble" role="dialog" aria-label="Word meaning"><b class="w"></b><div class="m"></div>
        <div class="br"><button data-a="sayWord">🔊 Hear it</button><button data-a="closeBubble">Close</button></div></div>`;
    $ = (q) => sh.querySelector(q);
    sh.addEventListener("click", onWidgetClick);
    $(".bar").addEventListener("click", (e) => {
      if (!active || !total) return;
      const r = e.currentTarget.getBoundingClientRect();
      jump(Math.floor(((e.clientX - r.left) / r.width) * total));
    });
    setupDrag();
    setupSettings();
    document.documentElement.appendChild(host);
    placeCard();
    chrome.runtime.sendMessage({ type: "health" }).then((h) => {
      const d = $(".dot");
      d.className = "dot " + (h && h.ok ? "ok" : "bad");
      d.title = h && h.ok ? "voice server on" + (h.ollama ? " · local AI on" : " · local AI off") :
        "voice server off — Chrome's built-in voice will be used (see README, step 2)";
    }).catch(() => {});
  }

  // ----- position & dragging (remembered across pages) -----
  let pos = null;
  function placeCard() {
    const c = $(".card"), w = c.offsetWidth || 330, h = c.offsetHeight || 200;
    const x = pos ? pos.x : innerWidth - w - 20, y = pos ? pos.y : innerHeight - h - 20;
    c.style.left = Math.max(6, Math.min(x, innerWidth - w - 6)) + "px";
    c.style.top = Math.max(6, Math.min(y, innerHeight - h - 6)) + "px";
  }
  chrome.storage.local.get("widgetPos").then((r) => { pos = r.widgetPos || null; if (host) placeCard(); });
  addEventListener("resize", () => host && placeCard());
  function setupDrag() {
    const head = $(".head"), c = $(".card");
    let sx, sy, ox, oy, moving = false;
    head.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      moving = true; head.setPointerCapture(e.pointerId);
      sx = e.clientX; sy = e.clientY; ox = c.offsetLeft; oy = c.offsetTop;
    });
    head.addEventListener("pointermove", (e) => {
      if (!moving) return;
      pos = { x: ox + e.clientX - sx, y: oy + e.clientY - sy };
      placeCard();
    });
    head.addEventListener("pointerup", () => {
      if (!moving) return;
      moving = false;
      pos = { x: c.offsetLeft, y: c.offsetTop };
      chrome.storage.local.set({ widgetPos: pos });
    });
    head.addEventListener("dblclick", (e) => { if (!e.target.closest("button")) { pos = null; chrome.storage.local.remove("widgetPos"); placeCard(); } });
  }

  // ----- settings inside the widget (same storage as the popup) -----
  let S = {};
  async function setupSettings() {
    S = { engine: "kokoro", voice: "bf_emma", speed: 1.05, partner: true, chromeVoice: "", tapMeaning: false, freeGpu: false,
      ...(await chrome.storage.sync.get(null)) };
    $(".freegpu").checked = S.freeGpu;
    $(".freegpu").onchange = () => { S.freeGpu = $(".freegpu").checked; chrome.storage.sync.set({ freeGpu: S.freeGpu }); };
    $(".engine").value = S.engine;
    $(".partner").checked = S.partner;
    $(".tap").checked = S.tapMeaning;
    await fillVoices();
    markSpeed();
    $(".engine").onchange = async () => { S.engine = $(".engine").value; await chrome.storage.sync.set({ engine: S.engine }); fillVoices(); showEngine(); };
    $(".voice").onchange = () => {
      const k = S.engine === "chrome" ? "chromeVoice" : "voice";
      S[k] = $(".voice").value; chrome.storage.sync.set({ [k]: S[k] });
    };
    $(".partner").onchange = () => chrome.storage.sync.set({ partner: $(".partner").checked });
    $(".tap").onchange = () => { S.tapMeaning = $(".tap").checked; chrome.storage.sync.set({ tapMeaning: S.tapMeaning }); };
    showEngine();
  }
  async function fillVoices() {
    const sel = $(".voice"); sel.textContent = "";
    if (S.engine === "chrome") {
      sel.add(new Option("Automatic (best UK English)", ""));
      const vs = (await chrome.runtime.sendMessage({ type: "chromeVoices" })) || [];
      for (const v of vs) sel.add(new Option(`${v.voiceName} (${v.lang})`, v.voiceName));
      sel.value = S.chromeVoice || "";
    } else {
      for (const [id, label] of KV) sel.add(new Option(label, id));
      sel.value = S.voice;
    }
  }
  function showEngine() {
    $(".partner").closest("label").style.display = S.engine === "chrome" ? "none" : "";
    $(".gpu").style.display = S.engine === "teacher" ? "" : "none";
    $(".eng").textContent = { kokoro: "Kokoro", teacher: "Teacher voice", chrome: "Chrome voice" }[S.engine] || "";
  }
  function markSpeed() {
    for (const b of sh.querySelectorAll(".chip")) b.classList.toggle("on", Math.abs(+b.dataset.speed - S.speed) < 0.001);
  }
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== "sync" || !host) return;
    for (const k in ch) S[k] = ch[k].newValue;
    if (ch.speed) markSpeed();
    if (ch.engine) { $(".engine").value = S.engine; fillVoices(); showEngine(); }
  });

  // ----- buttons -----
  const send = (m) => chrome.runtime.sendMessage(m).catch(() => {});
  const jump = (i) => send({ type: "control", action: "jump", index: Math.max(0, Math.min(i, total - 1)) });
  function sectionStarts() {
    const out = [];
    items.forEach((it, i) => { if (it.k === "h" && (!i || items[i - 1].grp !== it.grp)) out.push(i); });
    return out;
  }
  function onWidgetClick(e) {
    const chip = e.target.closest(".chip");
    if (chip) { S.speed = +chip.dataset.speed; markSpeed(); chrome.storage.sync.set({ speed: S.speed }); return; }
    const b = e.target.closest("button"); const a = b && b.dataset.a;
    if (!a) return;
    switch (a) {
      case "toggle": return active ? send({ type: "control", action: "toggle" }) : send({ type: "start", mode: "auto" });
      case "screen": return send({ type: "start", mode: "screen" });
      case "prev": case "next": return active && send({ type: "control", action: a });
      case "nextSec": { const n = sectionStarts().find((i) => i > current); return active && n != null && jump(n); }
      case "prevSec": {
        const s = sectionStarts().filter((i) => i < current);
        const at = s.length ? s[s.length - 1] : 0;
        return active && jump(current - at <= 1 && s.length > 1 ? s[s.length - 2] : at);
      }
      case "stop": return send({ type: "control", action: "stop" });
      case "close": send({ type: "control", action: "stop" }); hideBubble(); $(".panel").style.display = "none"; host.style.display = "none"; return;
      case "min": minimised = !minimised; $(".card").classList.toggle("min", minimised); b.textContent = minimised ? "▢" : "–"; return placeCard();
      case "more": { const m = $(".more"); m.hidden = !m.hidden; return placeCard(); }
      case "preview": return send({ type: "preview" });
      case "explain": return explainCurrent();
      case "closePanel": $(".panel").style.display = "none"; return;
      case "listen": return send({ type: "speakText", text: $(".txt").textContent });
      case "sayWord": return send({ type: "speakText", text: lastWord + ". " + $(".bubble .m").textContent });
      case "closeBubble": return hideBubble();
    }
  }
  const setStatus = (t) => { if ($) $(".pos").textContent = t; };
  function setPlaying(p) {
    playing = p;
    if (!$) return;
    for (const b of sh.querySelectorAll("[data-a=toggle]")) b.textContent = p ? "⏸" : "▶";
  }
  function setNow(i, n, text) {
    if (!$) return;
    total = n;
    $(".fill").style.width = n ? ((i + 1) / n) * 100 + "%" : "0";
    setStatus(n ? `${i + 1} / ${n}` : "ready");
    const t = text !== undefined ? text : items[i] && items[i].spoken;
    if (t) $(".now").textContent = t;
  }
  // Floating panels sit beside the card, inside the viewport.
  function besideCard(el, w) {
    const c = $(".card").getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(c.left, innerWidth - w - 8)) + "px";
    const below = c.bottom + 8, h = el.offsetHeight || 120;
    el.style.top = (below + h < innerHeight ? below : Math.max(8, c.top - h - 8)) + "px";
  }
  function notice(text) {
    showBar(); const n = $(".note"); n.textContent = text; n.style.display = "block"; besideCard(n, 330);
    setTimeout(() => (n.style.display = "none"), 7000);
  }
  function panel(text) {
    showBar(); $(".txt").textContent = text; const p = $(".panel"); p.style.display = "block"; besideCard(p, 360);
  }
  async function explainCurrent() {
    const it = items[current] || items[0];
    if (!it) return panel("Start reading first, then press Explain on the part you want explained.");
    send({ type: "control", action: "pause" });
    panel("Thinking on your computer (local AI)… the first answer can take about 30 seconds.");
    const res = await chrome.runtime.sendMessage({ type: "explain", text: it.para });
    panel(res && res.text ? res.text : "⚠ " + ((res && res.error) || "No answer"));
  }

  // ---------- word meanings: double-click a word (or single click when "Click any word" is on) ----------
  let lastWord = "";
  function hideBubble() { if ($) $(".bubble").style.display = "none"; }
  function contextFor(node) {
    const it = items.find((x) => { try { return x.range && x.range.intersectsNode(node); } catch (_) { return false; } });
    if (it) return it.spoken;
    const el = node.nodeType === 3 ? node.parentElement : node;
    return ((el && el.closest("p,li,td,h1,h2,h3,h4,dd,div")) || el || document.body).innerText.slice(0, 400);
  }
  async function define(word, node, rect) {
    showBar();
    lastWord = word;
    const b = $(".bubble");
    $(".bubble .w").textContent = word;
    $(".bubble .m").textContent = "Looking it up on your computer (local AI)…";
    b.style.display = "block";
    const w = Math.min(320, innerWidth - 16), h = b.offsetHeight || 110;
    b.style.left = Math.max(8, Math.min(rect.left, innerWidth - w - 8)) + "px";
    b.style.top = (rect.bottom + 8 + h < innerHeight ? rect.bottom + 8 : Math.max(8, rect.top - h - 8)) + "px";
    const res = await chrome.runtime.sendMessage({ type: "define", word, context: contextFor(node) }).catch((e) => ({ error: String(e) }));
    if (lastWord !== word) return;
    $(".bubble .m").textContent = res && res.text ? res.text : "⚠ " + ((res && res.error) || "No answer");
  }
  function fromHost(e) { return host && e.composedPath().includes(host); }
  document.addEventListener("dblclick", (e) => {
    if (fromHost(e) || !host || host.style.display === "none") return;
    const sel = getSelection();
    const w = sel && T.wordAt(sel.toString().trim(), 0);
    if (!w || sel.rangeCount === 0 || sel.toString().trim().length > 40) return;
    define(w, sel.anchorNode, sel.getRangeAt(0).getBoundingClientRect());
  });
  document.addEventListener("click", (e) => {
    if (fromHost(e) || !host) return;
    if ($ && $(".bubble").style.display === "block" && !e.altKey) hideBubble();
    if (!S.tapMeaning || e.altKey || host.style.display === "none") return;
    if (e.target.closest("a,button,input,select,textarea,label,[contenteditable],[role=button]")) return;
    if (getSelection() && !getSelection().isCollapsed) return;
    const p = document.caretPositionFromPoint && document.caretPositionFromPoint(e.clientX, e.clientY);
    if (!p || !p.offsetNode || p.offsetNode.nodeType !== 3) return;
    const w = T.wordAt(p.offsetNode.nodeValue, p.offset);
    if (!w) return;
    const r = document.createRange(); r.setStart(p.offsetNode, p.offset); r.collapse(true);
    const rect = r.getBoundingClientRect();
    define(w, p.offsetNode, { left: rect.left, top: rect.top, bottom: rect.bottom || rect.top + 16 });
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hideBubble(); });

  function stopped() {
    clearHighlight(); items = []; current = -1; active = false; total = 0; wordMode = false;
    if (host) { setPlaying(false); setStatus("finished"); $(".fill").style.width = "0"; }
  }

  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    switch (msg.type) {
      case "collect": reply(collect(msg.mode)); return;
      case "showWidget": showBar(); reply(true); return;
      case "highlight": active = true; highlight(msg.index, msg.total); setNow(msg.index, msg.total); setPlaying(true); break;
      case "word": wordHighlight(msg.index, msg.w); break;
      case "progress": active = true; showBar(); setNow(msg.index, msg.total, "Reading the explanation aloud…"); setPlaying(true); break;
      case "preparing":
        showBar(); setStatus("preparing…");
        $(".now").textContent = `Preparing the Teacher voice on your graphics card — starts in about ${msg.eta} s. (Choose Kokoro in ⚙ to start straight away.)`;
        break;
      case "paused": setPlaying(false); break;
      case "resumed": setPlaying(true); break;
      case "stopped": stopped(); break;
      case "notice": notice(msg.text); break;
      case "explainStart": panel("Thinking on your computer (local AI)… the first answer can take about 30 seconds."); break;
      case "explainResult": panel(msg.text || "⚠ " + msg.error); break;
    }
  });
})();
