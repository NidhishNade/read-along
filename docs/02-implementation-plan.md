# Read Along — Implementation Plan

## Architecture
```
 Web page ──(content.js: extract text, split sentences, highlight)──┐
                                                                    │ messages
 Popup / floating bar / right-click menu / Alt+Shift+R ──► background.js (service worker: queue + engine)
                                                                    │
         ┌──────────────── engine "kokoro" ─────────────────────────┤──────── engine "chrome" ───────┐
         │ fetch WAV  http://127.0.0.1:8765/tts                     │   chrome.tts.speak (en-GB)      │
         │ play in offscreen.html (immune to page CSP)              │                                 │
         ▼                                                          ▼                                 │
 companion/server.py (Python, local)  ── Kokoro-82M (bf_emma …)     Ollama 127.0.0.1:11434 ◄── /explain
```

## Files (`extension/`)
| File | Job |
|------|-----|
| `manifest.json` | MV3; perms `storage, contextMenus, offscreen, tts, activeTab, scripting`; host `http://127.0.0.1/*`; command Alt+Shift+R. |
| `lib/text.js` | Pure functions (unit-tested in Node): `normalizeForSpeech`, `splitSentences`. |
| `content.js` | Collect readable blocks, highlight the current sentence with the CSS Custom Highlight API (page DOM untouched), floating mini-bar (play/pause, stop, prev/next sentence, explain), Alt+click a sentence to jump to it. |
| `background.js` | Playback queue (sentence list, index, state), engine selection, prefetch next 2 Kokoro clips, fallback to Chrome voice if companion is down, context menus ("Read selection", "Read from here", "Explain simply"). |
| `offscreen.html/js` | Fetches each WAV from the companion, plays it from a blob URL (prefetching 2 ahead), reports progress / done. |
| `popup.html/js` | Start/stop, voice, speed, engine, server status light. |
| `options.html/js` | Server URL, LLM model, highlight colour. |

## Companion (`companion/`)
- `server.py` — stdlib `http.server` + Kokoro: `GET /health`, `GET /voices`, `POST /tts {text, voice, speed}` → `audio/wav`, `POST /explain {text, mode}` → proxies Ollama. Binds 127.0.0.1 only, max 2 000 chars per request, LRU cache of recent clips.
- `requirements.txt`, `start.ps1` / `start.sh`.

## Quality / Overseer harness (`eval/`)
- `samples.json` — Pega-style paragraphs (case types, stages, data pages, SLAs) + tricky text (e.g., i.e., v8.7, URLs, bullet lists).
- `test_text.mjs` — unit tests for splitter/normaliser.
- `clarity_eval.py` — for each sample: normalise → Kokoro → faster-whisper → WER; Ollama judge gives gist score 1–10 with reason. Writes `eval/report.md`. Pass bar: mean gist ≥ 9, each ≥ 8, mean WER ≤ 8 %.

## Key decisions
1. Sentence-level chunks (not whole page) → fast first audio (< 1.5 s), precise highlight, easy skip.
2. Prefetch 2 ahead to remove gaps.
3. All network traffic local; no analytics; MIT licence.

## Revision 1 — Overseer review (7/10) fixes
1. **Companion security**: accept only `Origin: chrome-extension://…` (optionally pinned with `READALONG_EXTENSION_ID`), reject any other Origin, require `Host` = `127.0.0.1:<port>` or `localhost:<port>` (DNS-rebinding guard), send **no** CORS headers (host_permissions bypass CORS/Local Network Access).
2. **Service-worker lifetime**: the Kokoro playback queue (sentences, index, prefetch) lives in the **offscreen document**, which stays alive while audio plays and fetches WAV directly. The worker only routes messages, owns `chrome.tts` (Chrome engine) and mirrors minimal state in `chrome.storage.session`. Offscreen is created via `chrome.runtime.getContexts` check (one only) and recreated on demand.
3. **Highlighting**: **CSS Custom Highlight API** (`CSS.highlights` + `Range`) — zero DOM mutation, works across `<a>/<b>/<code>`. Content script injected on demand (`activeTab` + `scripting.executeScript`), top frame (v1); iframes in backlog.
4. **Voice choice measured**: Phase 3 compares `bf_emma`, `bm_george`, `af_heart` (WER, gist, words/min); default = best British voice meeting the bar, else `af_heart`. Verify espeak-ng presence so misaki doesn't drop unknown jargon.
5. **Eval**: WER vs the *normalised* text with Whisper-style normaliser (lowercase, strip punctuation, number words); speaking rate target 150–185 wpm; judge model `gemma4:12b`; Phase 4 gate includes a human listening check by the user.
Nice-to-have adopted: per-paragraph "Key idea" summary via local LLM (Explain menu).
