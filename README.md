# 🔊 Read Along

**Free, open-source read-aloud for learning.** Hear any web page (Pega Academy, docs, articles, PDFs)
in a clear, lively **British** (or American) voice while the current sentence is highlighted, so you
read and listen at the same time. Optionally ask a **local AI** to "explain this simply".

- 🗣 Natural open-source voices: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0),
  running on **your** computer, so there are no accounts, no API keys and no cost.
- 🟨 **Word-by-word highlighting** inside a lightly tinted sentence, without changing the page (CSS Custom Highlight API).
- 🖼 Reads the hidden text of Pega's "click the + icons" pictures (H5P hotspots) as *Point 1, Point 2…*, with a ring around the picture.
- 🧑‍🏫 Reads like a teacher: pauses before new sections, headings and notes in a second voice,
  "Step 2." for numbered steps, "Note." for callouts.
- 🎛 Floating widget you can drag anywhere: play/pause, skip line, next/previous section, speed, voice
  (with a ▶ Try button), **Alt+click** any sentence to jump there.
- 📖 **Word meanings:** double-click any word for its meaning *in that sentence* (local AI).
- 💡 "Explain simply" + glossary using your local [Ollama](https://ollama.com) model.
- 🎙 Optional **Teacher voice** (Chatterbox Turbo, MIT, NVIDIA GPU): livelier, explaining tone; free, no account.
- 🔌 Works with no setup too: it falls back to Chrome's built-in "Google UK English" voice.
- 🔒 Private: everything stays on `127.0.0.1`. No analytics.

## Quick start

### 1. Install the extension (2 minutes)
1. Download or clone this repository.
2. Open `chrome://extensions`, switch on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension/` folder.
4. Pin 🔊 Read Along to the toolbar. Clicking it opens the floating widget on the page.

You can now read pages with Chrome's built-in voice. For the much nicer Kokoro voice, continue to step 2.

### 2. Start the voice companion (natural voice)
Needs **Python 3.10, 3.11 or 3.12**. Kokoro does not support Python 3.13+ yet.
Check with `py -0` (Windows) or `python3.12 --version` (macOS/Linux).

**Windows (PowerShell):**
```powershell
cd companion
py -3.12 -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python server.py
```
Or run `powershell -ExecutionPolicy Bypass -File companion\start.ps1`, which does the same.

**macOS / Linux:**
```sh
cd companion
python3.12 -m venv .venv
# Linux only: CPU-only torch avoids a multi-GB CUDA download (skip on macOS)
.venv/bin/pip install torch --index-url https://download.pytorch.org/whl/cpu
.venv/bin/pip install -r requirements.txt
.venv/bin/python server.py
```
Or run `./start.sh`, which does the same.

The first run downloads the voice model (~330 MB). When you see
`Read Along companion ready on http://127.0.0.1:8765`, the widget's light turns green.

### 3. (Optional) Local AI "Explain simply"
Install [Ollama](https://ollama.com), then `ollama pull qwen2.5:7b-instruct`. Change the model in the
extension's **Options** page. This also powers **word meanings** (the first answer takes ~10 s while the
model loads, then about 1 s).

### 4. (Optional) Teacher voice: needs an NVIDIA GPU (about 3.5 GB free)
In the same Python environment:
```
pip install "chatterbox-tts>=0.1.5"
python companion/server.py --get-teacher     # one-time download, ~4 GB, free, no account
```
Restart the companion, then pick **Teacher** in the widget's ⚙. It copies the Kokoro voice you chose, so the
accent stays the same, but speaks with more expression.
- It **prepares a little, then plays**: about 25 s the first time on an 8 GB laptop GPU (up to about a minute if
  it has to make room first). A lesson you have already heard starts at once.
- If your local AI (Ollama) is using the GPU, the Teacher voice won't fit next to it. Turn on
  **"Teacher may unload the local AI"** in ⚙ to let it unload Ollama while you listen (Ollama reloads by
  itself for the next Explain or word meaning). Without that, it tells you why and Kokoro reads instead.
- If it can't keep up, it switches to Kokoro on its own and tells you.

## How to use
| Action | How |
|---|---|
| Open the widget | Click the 🔊 toolbar icon. Drag it by its title bar; double-click the title bar to reset |
| Read the page (or your selection) | ▶ in the widget, or **Alt+Shift+R** |
| Read from where you are | **From here** in the widget, or right-click → *Read aloud: from top of screen* |
| Skip a line / a section | ↶ ↷ (line) and ⏮ ⏭ (section) in the widget, or click the progress bar |
| Pause / resume | **Alt+Shift+R** or ▶/⏸ in the widget |
| Jump to a sentence | **Alt+click** it |
| Meaning of a word | **Double-click** it (or switch on *Click any word for its meaning* in ⚙) |
| Explain a paragraph | 💡 **Explain** in the widget, or select text → right-click → *Explain simply (local AI)* |
| Change voice / speed | ⚙ in the widget (**▶ Try** plays a sample) |
| Pictures with + hotspots | Read automatically where the picture is: "This picture has 3 points to explore. Point 1…" |
| PDFs | Select text in the PDF → right-click → *Read aloud: selection* (no highlight in Chrome's PDF viewer) |

### Voices
| Voice | Accent | Character |
|---|---|---|
| `bf_emma` | British | bright and clear (default) |
| `bm_george` | British | confident |
| `bf_isabella`, `bm_fable`, `bm_lewis` | British | warm / lively / calm |
| `af_heart`, `af_bella`, `am_michael` | American | energetic / upbeat / steady |

See [`eval/report.md`](eval/report.md) for measured clarity scores.

## Quality checks
- `node eval/test_text.mjs`: sentence splitting and speech normalisation (e.g. → "for example", URLs → "link").
- `python eval/clarity_eval.py`: speaks sample lessons, transcribes them back with faster-whisper,
  and measures **word error rate**, **words per minute**, and a local-LLM **gist score /10**.

## Security
- The companion only listens on `127.0.0.1`, so nothing on your network or the internet can reach it.
- It refuses requests from websites (only `chrome-extension://` origins) and checks the `Host` header
  to block DNS rebinding.
- **Pinned to your extension automatically:** the first extension that connects is remembered in
  `~/.read-along/pinned_extension`, and every other extension is refused from then on.
  If you reinstall the extension from a different folder (its ID changes), run
  `python companion/server.py --reset-pin`. To pin a fixed ID yourself, set `READALONG_EXTENSION_ID`.
- The floating widget uses a *closed* shadow root, so the page's own scripts can't read or press it.
- Nothing is sent to the cloud: the text goes only to the companion and Ollama on your own PC.

## Roadmap
Full PDF reading with highlight (pdf.js viewer) · iframe content · no-install
in-browser voice (kokoro-js / WebGPU) · Chrome Web Store release.

## Licence
MIT (see [LICENSE](LICENSE)). Voices: Kokoro-82M, Apache-2.0. Contributions welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).
