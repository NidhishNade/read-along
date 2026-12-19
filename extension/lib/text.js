// Read Along — text helpers (pure functions, no DOM). Shared by content script and Node tests.
(function (root) {
  "use strict";

  // Abbreviations that end in "." but do NOT end a sentence.
  const NO_BREAK = [
    "e.g", "i.e", "etc", "vs", "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st",
    "no", "fig", "approx", "dept", "inc", "ltd", "co", "cf", "al", "p", "pp", "vol", "ch", "sec",
  ];

  // Spoken replacements that help a listener keep the meaning.
  const SPOKEN = [
    [/\be\.g\.,?/gi, "for example,"],
    [/\bi\.e\.,?/gi, "that is,"],
    [/\betc\.(?=\s*[a-z,;:)])/g, "et cetera"],   // mid-sentence
    [/\betc\./gi, "et cetera."],                  // sentence end keeps its full stop
    [/\bvs\.?(?=\s)/gi, "versus"],
    [/\bapprox\.(?=\s)/gi, "approximately"],
    [/\bw\/o\b/gi, "without"],
    [/\bw\/(?=\s)/gi, "with"],
    [/&/g, " and "],
    [/\s*->\s*|\s*→\s*/g, " then "],
    [/\s*=>\s*/g, " gives "],
    [/(\d)\s*%/g, "$1 percent"],
    [/(^|\s)~(?=\d)/g, "$1about "],
    [/\bhttps?:\/\/\S+/gi, "(link)"],
    [/\bwww\.\S+/gi, "(link)"],
    [/\S+@\S+\.\w{2,}/g, "(email address)"],
    [/[•▪►✓✔]+/g, " "],
    [/[_*#`|]{1,}/g, " "],                         // markdown/table debris
    [/\s*\(\s*\)\s*/g, " "],
    [/\.{3,}|…/g, ", "],
  ];

  function normalizeForSpeech(text) {
    let t = String(text || "").replace(/ /g, " ");
    for (const [re, rep] of SPOKEN) t = t.replace(re, rep);
    // "PegaSystems" camel words stay; split ALLCAPS-with-dash ids like "SLA-based" fine as is.
    t = t.replace(/\s+([,.;:!?])/g, "$1").replace(/,\s*,/g, ",").replace(/\s{2,}/g, " ").trim();
    return t;
  }

  // Split into sentences without breaking on "e.g.", "v8.7", "3.5", "U.S.", initials, etc.
  function splitSentences(text) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (!t) return [];
    const out = [];
    let start = 0;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (ch !== "." && ch !== "!" && ch !== "?") continue;
      // absorb runs like "?!" and closing quotes/brackets
      let end = i + 1;
      while (end < t.length && /[.!?"'”’)\]]/.test(t[end])) end++;
      if (end < t.length && t[end] !== " ") { i = end - 1; continue; }   // "v8.7", "a.b"
      if (ch === ".") {
        const before = t.slice(start, i);
        const word = (before.match(/([A-Za-z]+)$/) || [, ""])[1].toLowerCase();
        if (NO_BREAK.includes(word)) continue;
        if (/(^|[\s.])[A-Za-z]$/.test(before)) continue;              // initials "J. Smith", "U.S."
        const next = t.slice(end + 1, end + 3);
        if (next && /^[a-z]/.test(next)) continue;                    // next word lowercase → not a break
      }
      const piece = t.slice(start, end).trim();
      if (piece) out.push(piece);
      start = end;
      i = end - 1;
    }
    const tail = t.slice(start).trim();
    if (tail) out.push(tail);
    return mergeShort(splitLong(out));
  }

  // Very long sentences sound breathless and are slow to synthesize: split at ; or , near the middle.
  function splitLong(list, max = 260) {
    const res = [];
    for (const s of list) {
      if (s.length <= max) { res.push(s); continue; }
      let rest = s;
      while (rest.length > max) {
        let cut = -1;
        for (const sep of ["; ", ": ", ", ", " — ", " - ", " and ", " "]) {
          const idx = rest.lastIndexOf(sep, max);
          if (idx > max * 0.4) { cut = idx + sep.trimEnd().length; break; }
        }
        if (cut < 0) cut = max;
        res.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) res.push(rest);
    }
    return res;
  }

  // Tiny fragments ("Yes." "1.") sound choppy: glue them to the next sentence.
  function mergeShort(list, min = 12) {
    const res = [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.length < min && i + 1 < list.length && !/[!?]$/.test(s)) {
        list[i + 1] = s + " " + list[i + 1];
      } else if (s.length < min && i + 1 === list.length && res.length) {
        res[res.length - 1] += " " + s;              // trailing fragment joins the one before
      } else res.push(s);
    }
    return res;
  }

  // Headings / list items often lack end punctuation: add one so the voice pauses.
  function ensureEndPunct(s) {
    return /[.!?:;]["'”’)\]]?$/.test(s) ? s : s + ".";
  }

  const api = { normalizeForSpeech, splitSentences, ensureEndPunct };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ReadAlongText = api;
})(typeof self !== "undefined" ? self : this);
