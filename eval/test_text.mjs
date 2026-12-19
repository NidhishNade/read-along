// Run: node eval/test_text.mjs
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const T = require("../extension/lib/text.js");
let pass = 0, fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : `\n   got:  ${JSON.stringify(got)}\n   want: ${JSON.stringify(want)}`}`);
};

eq("basic split", T.splitSentences("A case type models work. Stages group steps! Is it done? Yes."),
  ["A case type models work.", "Stages group steps!", "Is it done? Yes."]);
eq("no split on e.g. / i.e.", T.splitSentences("Use a data page, e.g. for lookups. It caches data, i.e. it is fast."),
  ["Use a data page, e.g. for lookups.", "It caches data, i.e. it is fast."]);
eq("no split on versions/decimals", T.splitSentences("Pega 8.7 added this. Cost was 3.5 points."),
  ["Pega 8.7 added this.", "Cost was 3.5 points."]);
eq("no split on initials", T.splitSentences("Ask J. Smith in the U.S. office today. Then continue."),
  ["Ask J. Smith in the U.S. office today.", "Then continue."]);
eq("quotes after stop", T.splitSentences('He said "Go." Then we left.'), ['He said "Go."', "Then we left."]);
eq("normalise abbreviations", T.normalizeForSpeech("Use stages e.g. Create, Review, etc. and SLAs, i.e. goals & deadlines."),
  "Use stages for example, Create, Review, et cetera and SLAs, that is, goals and deadlines.");
eq("normalise url/percent/arrow", T.normalizeForSpeech("See https://academy.pega.com/x — 95% done -> next"),
  "See (link) — 95 percent done then next");
eq("ensureEndPunct heading", T.ensureEndPunct("Case Life Cycle"), "Case Life Cycle.");
const long = "This sentence is long, " + "and it keeps going with more words, ".repeat(10) + "until it ends.";
eq("long sentence split ≤ 260", T.splitSentences(long).every((s) => s.length <= 260), true);
eq("short fragment merged", T.splitSentences("Note. A process has steps."), ["Note. A process has steps."]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
