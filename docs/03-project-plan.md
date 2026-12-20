# Read Along — Project Plan

## Roles
- **Builder** (Claude): writes plans, code, tests.
- **Overseer**: independent reviewer. Gates each phase with a score /10 (pass ≥ 9; raised from 8 on 2026-12-20). Checks: does the
  listener get the gist of words, sentences, paragraphs and ideas; is the voice clear, unjumbled,
  British-leaning and energetic; is it usable and open-source ready. Returns fixes when < 8.
- **Local LLM** (Ollama qwen2.5): explain/glossary feature and the gist-judge inside the eval harness
  (keeps repetitive token-heavy scoring off the cloud).

## Phases
| Phase | Output | Gate |
|-------|--------|------|
| 0 Plan | research / implementation / project plans | Overseer ≥ 9 |
| 1 Core | text lib + tests, companion server (Kokoro + explain) | unit tests pass, `/health` OK |
| 2 Extension | manifest, background, offscreen, content (highlight + mini-bar), popup, options | loads unpacked w/o errors |
| 3 Quality | clarity eval (WER + gist judge) on sample set | mean gist ≥ 9, WER ≤ 8 % |
| 4 Verify | Overseer code + UX + eval review | Overseer ≥ 9 |
| 5 Open source | README, LICENSE (MIT), CONTRIBUTING, git init | ready to push to GitHub (user's call) |

## Risks
| Risk | Mitigation |
|------|-----------|
| Companion not running | Auto-fallback to Chrome en-GB voice + status light + "how to start" hint. |
| Page CSP blocks audio | Offscreen document playback. |
| Highlight breaks page layout | Only wrap text nodes inside chosen blocks; "Stop" fully unwraps. |
| Ollama blocks extension origin | Route through companion server. |
| Slow CPU synthesis | Sentence chunks + prefetch + clip cache. |

## Out of scope v1 (backlog)
Full-PDF reading with highlight (Chrome's PDF viewer isn't scriptable → v2: pdf.js viewer page). **v1 PDF support:** select text in the PDF → right-click "Read selection" (context menus receive `selectionText` from the PDF viewer), audio plays without highlight, in-browser kokoro-js no-install mode, Chrome Web Store listing, word-level highlighting.
