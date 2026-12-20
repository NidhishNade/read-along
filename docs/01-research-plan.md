# Read Along — Research Plan

## Problem
When learning from dense pages (e.g. Pega Academy), reading alone doesn't stick. Hearing the text
*while* seeing the current sentence highlighted (dual coding / "read-along") improves focus and recall.
Existing TTS extensions with good voices are paid. Goal: a **free, open-source Chrome extension** with
clear, energetic **British English** voices, plus a local-LLM "explain this simply" helper.

## Questions & findings

| # | Question | Finding / decision |
|---|----------|--------------------|
| R1 | Which free voices are clear enough to imitate? | **Kokoro-82M** (Apache-2.0, open weights) — natural prosody, British voices `bf_emma`, `bf_isabella`, `bm_george`, `bm_lewis`, `bm_fable`; US voices `af_heart`, `af_bella`. **Piper** (MIT) en_GB voices (`alba`, `northern_english_male`) are lighter but flatter. Chrome built-in `Google UK English Female` is free but needs no setup and sounds robotic. → Kokoro is primary, Chrome voices are zero-setup fallback. |
| R2 | How to run Kokoro from an extension? | MV3 extensions can't run PyTorch. Options: (a) kokoro-js in-browser (WASM/WebGPU, ~90 MB download, slow on CPU), (b) **local companion server** on `127.0.0.1` (Python, Kokoro already installed). → (b) for v1; (a) noted for v2 (no-install mode). |
| R3 | Where to play audio without page CSP blocking it? | Pages like Pega may forbid `blob:`/`data:` media in their CSP. → Play audio in an **offscreen document** (`chrome.offscreen`, reason `AUDIO_PLAYBACK`); built-in voices via `chrome.tts`. The page only gets highlight CSS. |
| R4 | How to get the *learning text*, not menus? | Selection first; else main-content heuristic (`article`, `main`, `[role=main]`, largest text block), skipping `nav/header/footer/aside/script/button`. Read block by block (p, li, h1-h6, td). |
| R5 | How to keep the gist when speaking? | Text normalisation: expand abbreviations (e.g. → "for example", i.e. → "that is", etc. → "et cetera"), say URLs as "link", collapse bullets, keep headings as their own sentence with a pause, robust sentence splitter that doesn't break on "e.g." / "v1.2" / "Mr.". |
| R6 | "Energetic but clear"? | Kokoro speed 1.05–1.1 with `bf_emma` (bright, crisp). Short sentence chunks keep pacing lively; brief gap between blocks for comprehension. User speed slider 0.8–1.4. |
| R7 | Using the local LLM | Ollama (`qwen2.5:7b-instruct`) via the companion server (avoids Ollama's browser-origin block): **Explain simply** (plain-English rewrite + 3 key terms) and **Glossary** for a paragraph, then read it aloud. Runs locally → zero cloud tokens. |
| R8 | How do we *measure* clarity & gist (Overseer)? | Objective loop: text → Kokoro audio → **faster-whisper** transcript → (1) word error rate vs source, (2) Ollama judge rates "could a learner get the gist?" 1–10. Target: **WER ≤ 8 %, gist ≥ 9/10** on a Pega-style test set. |

## Sources to confirm during build
- Kokoro voices list (hexgrad/Kokoro-82M `VOICES.md`), `KPipeline(lang_code='b')` for British.
- Chrome MV3 docs: `chrome.offscreen`, `chrome.tts`, `chrome.contextMenus`, host permissions for `http://127.0.0.1/*`.
- Ollama `/api/generate` (non-streaming JSON).
