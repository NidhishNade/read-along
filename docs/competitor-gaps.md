# Read Along vs other read-aloud tools (Dec 2026)

Compared against:
- **Read Aloud** by ken107: open source, MIT.
- **Speechify**: paid; free trial.
- **NaturalReader**: has a free plan.
- **ReadTone**, **Read Aloud Pro** and **ReadX**: Chrome Web Store listings.

Feature claims come from each tool's own page or README. Nothing was tested hands-on.

## Where Read Along is already ahead
| Read Along | Others |
|---|---|
| 100% free and private: voices and AI run on your PC | Best voices are paid cloud voices (Speechify, NaturalReader, ken107's WaveNet/Polly) |
| Teacher-style pacing: pauses at sections, a second voice for headings, "Step 2." / "Note." | None found; they read text flat, in order |
| Double-click a word for its meaning in context | Not in any of the tools checked |
| "Explain simply" for a paragraph (local AI) | Speechify and NaturalReader have AI summaries and chat, cloud only |
| Never changes the page (highlight layer only) | ken107 and Speechify switch to a reader mode or sidebar |
| Skips Pega boilerplate, counts collapsed sections | Generic |

## Where we are behind, ranked by value for learning
| # | Missing feature | Who has it | Effort | Notes |
|---|---|---|---|---|
| 1 | ~~Word-by-word highlight~~ **done in v0.4** | Speechify, ReadTone, NaturalReader | M | Kokoro word timings; Teacher borrows Kokoro's rhythm; Chrome voices where they report words |
| 2 | ~~Read text inside images~~ **Pega hotspots done in v0.4** (OCR of real image text still open) | Speechify, NaturalReader | M | Likely the Pega "+ hotspot" gap. Local options: Tesseract.js or a small vision model in Ollama |
| 3 | **Pronunciation fixes list** (say "Pega" as "PEG-uh", etc.) | ReadX, NaturalReader | S | A user-editable table in ⚙ |
| 4 | **Full PDF reading with highlight** | all three | M | Open PDFs in a bundled pdf.js viewer |
| 5 | **More shortcuts**: stop, back, forward, faster, slower | ken107 (Alt+P/O/,/.) | S | We have only Alt+Shift+R |
| 6 | **Wider speed range** (0.5x–2.5x) | ken107 0.1–10x, Speechify up to 4.5x | S | Ours: 0.9–1.3x |
| 7 | **Quiz me / key points** after a section | NaturalReader (quizzes), Speechify (Q&A) | S–M | Fits learning; local AI already there |
| 8 | **Save as MP3** for offline listening | ReadTone, Read Aloud Pro, NaturalReader | S | Join the clips we already make |
| 9 | **Resume where I left off** + history | Speechify (sync), Read Aloud AI (history) | S | Save position per URL |
| 10 | **Focus mode** (dim everything but the current paragraph), dyslexia font | NaturalReader, Read Aloud AI | S | |
| 11 | **Describe a voice in words** | NaturalReader (voice design) | M | Qwen3-TTS VoiceDesign does this, being tested |
| 12 | Many languages (40–90) | all | L | Kokoro has some; low priority for Pega |
| — | Mobile apps, cross-device sync, dictation | Speechify, NaturalReader | XL | Out of scope for a free local tool |

S = hours, M = a day, L/XL = days or more.

## Suggested next batch
- 1 to 3 (word highlight, image text, pronunciation list) fix the most noticeable gaps.
- 5, 6 and 9 are quick wins.

## Voice trial (same 12-sentence Pega passage, RTX 5060 8 GB)
| Voice | Licence | Pitch spread (semitones) | Word error (Whisper) | Seconds of work per second of speech | GPU memory |
|---|---|---|---|---|---|
| Kokoro (current default) | Apache-2.0 | 3.83 | 0.0% | ~0.05 | <1 GB |
| Chatterbox (current Teacher) | MIT | 4.25 | 1.2% | ~1.0 | ~3 GB |
| **Chatterbox Turbo** | MIT | **5.27** | 0.6% | **0.54** | 3.3 GB |
| Qwen3-TTS 1.7B VoiceDesign | Apache-2.0 | 4.23 | 0.6% | 2.62 (no flash-attn on Windows) | 4.9 GB |

Qwen3 is too slow for live reading on this GPU. Chatterbox Turbo is the best candidate to replace the Teacher engine.
