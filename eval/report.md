# Read Along — clarity & gist report

Judge: `gemma4:12b` (local Ollama) · ASR: faster-whisper `small.en` · speed ×1.05

Pass bar: mean gist ≥ 9, every sample ≥ 8, mean WER ≤ 8 %, rate 150–185 wpm.

| Voice | Mean gist | Min gist | Mean WER | Words/min | Pass |
|---|---|---|---|---|---|
| bf_emma | 9.9 | 9 | 2.1% | 156 | ✅ |
| bm_george | 9.9 | 9 | 2.1% | 138 | ❌ |
| af_heart | 9.9 | 9 | 3.7% | 145 | ❌ |

## Per sample

| Voice | Sample | Gist | WER | wpm | Judge reason |
|---|---|---|---|---|---|
| bf_emma | case-type | 10 | 0.0% | 161 | The transcript captures all key terms, the core definition, and the illustrative example perfectly. |
| bf_emma | stages | 10 | 0.0% | 167 | The transcript captures every key term and maintains the exact meaning of the original text, with only minor stylistic substitutions (e.g., 'that is' for 'i.e.' and 'for example' for 'e.g.'). |
| bf_emma | data-page | 10 | 2.2% | 172 | The transcript captures all key terms, technical concepts, and the core meaning of the original text perfectly. |
| bf_emma | sla | 10 | 0.0% | 159 | The transcript captures every key term, clause, and the full meaning of the original text perfectly. |
| bf_emma | constellation | 10 | 0.0% | 141 | The transcript captures every key term, the core technical meaning, and the logical flow of the original text perfectly. |
| bf_emma | jargon | 9 | 5.3% | 165 | The transcript captures all key technical terms and the core instructions, with only a minor phrasing glitch in the middle clause that doesn't significantly obscure the meaning. |
| bf_emma | list-heading | 10 | 7.4% | 123 | The transcript captures all key terms, technical details, and the core meaning of every sentence perfectly. |
| bm_george | case-type | 10 | 0.0% | 142 | The transcript captures every key term and maintains the exact meaning of the original text without any omissions or errors. |
| bm_george | stages | 10 | 0.0% | 149 | The transcript captures every key term and maintains the exact meaning of the original text, only replacing abbreviations with their full spoken equivalents. |
| bm_george | data-page | 10 | 2.2% | 155 | The transcript captures all key terms, technical concepts, and the core meaning of the original text perfectly. |
| bm_george | sla | 10 | 0.0% | 142 | The transcript captures every key term, clause, and the full meaning of the original text perfectly. |
| bm_george | constellation | 10 | 0.0% | 126 | The transcript captures every key term, the core meaning of both sentences, and the overall technical concept perfectly. |
| bm_george | jargon | 9 | 5.3% | 144 | The transcript captures all key technical terms and the core instructions, with only a minor phrasing glitch in the 'rulesets, when rules' section that doesn't significantly obscure the meaning. |
| bm_george | list-heading | 10 | 7.4% | 111 | The transcript captures all key terms, technical details, and the core meaning of every sentence perfectly. |
| af_heart | case-type | 10 | 0.0% | 151 | The transcript captures every key term and maintains the exact meaning of the original text without any omissions or errors. |
| af_heart | stages | 10 | 0.0% | 156 | The transcript captures every key term and maintains the exact meaning of the original text, with only minor stylistic changes to sentence structure. |
| af_heart | data-page | 10 | 2.2% | 162 | The transcript is perfectly accurate and captures all key technical terms and the core meaning of the text. |
| af_heart | sla | 10 | 0.0% | 149 | The transcript captures every key term, clause, and the full meaning of the original text perfectly. |
| af_heart | constellation | 10 | 0.0% | 130 | The transcript captures every key term, clause, and the core meaning of the original text perfectly. |
| af_heart | jargon | 9 | 5.3% | 153 | The transcript captures all key technical terms and the core instructions perfectly, with only a minor phrasing glitch in the middle that doesn't obscure the meaning. |
| af_heart | list-heading | 10 | 18.5% | 116 | The transcript captures all key terms, figures, and the core meaning of every sentence perfectly. |

## What the listener heard (transcripts)

- **bf_emma / case-type:** A case type is a template for a business transaction. It defines the stages, processes and steps that a case follows from creation to resolution. For example, an insurance claim moves through create, review approve and resolve.
- **bf_emma / stages:** Stages represent the major milestones of a case, that is, the points where the case changes hands or status. Each stage contains one or more processes, and each process contains steps, for example a form to collect data or an automated email.
- **bf_emma / data-page:** A data page, also called a declare page, retrieves data from a source, such as a database or a REST API, and caches it in memory. Pega 8.7 lets you scope data pages to a thread, requester or node, which affects performance and freshness.
- **bf_emma / sla:** A Service Level Agreement, or SLA, sets goals and deadlines for completing work. When an assignment passes its goal, its urgency increases by 10. When it passes the deadline, the case can escalate to a manager automatically.
- **bf_emma / constellation:** Constellation is PEGA's modern UI architecture. Instead of designing every screen by hand, you configure views, and Constellation renders them consistently with the design system. So apps stay accessible and upgrade friendly.
- **bf_emma / jargon:** Use the App Studio and Dev Studio workspaces together. Configure the DCO in App Studio, then open the rule sets when rules and decision tables in Dev Studio. Check the tracer and the clipboard when a flow action fails.
- **bf_emma / list-heading:** Key benefits of situational layer cake, reuse rules across divisions, specialise behaviour by class, rule set or circumstance, reduce maintenance costs by about 30% in large organisations.
- **bm_george / case-type:** A case type is a template for a business transaction. It defines the stages, processes, and steps that a case follows from creation to resolution. For example, an insurance claim moves through create, review, approve, and resolve.
- **bm_george / stages:** Stages represent the major milestones of a case, that is, the points where the case changes hands or status. Each stage contains one or more processes and each process contains steps, for example, a form to collect data or an automated email.
- **bm_george / data-page:** A data page, also called a declare page, retrieves data from a source, such as a database or a REST API, and caches it in memory. PEGA 8.7 lets you scope data pages to a thread, requester, or node, which affects performance and freshness.
- **bm_george / sla:** A Service Level Agreement, or SLA, sets goals and deadlines for completing work. When an assignment passes its goal, its urgency increases by 10. When it passes the deadline, the case can escalate to a manager automatically.
- **bm_george / constellation:** Constellation is PEGA's modern UI architecture. Instead of designing every screen by hand, you configure views and Constellation renders them consistently with the design system, so apps stay accessible and upgrade friendly.
- **bm_george / jargon:** Use the App Studio and Dev Studio workspaces together, configure the DCO in App Studio, then open the rule sets when rules and decision tables in Dev Studio. Check the tracer and the clipboard when a flow action fails.
- **bm_george / list-heading:** Key benefits of situational layer cake, reuse rules across divisions, specialise behaviour by class, rule set or circumstance, reduce maintenance costs by about 30% in large organisations.
- **af_heart / case-type:** A case type is a template for a business transaction. It defines the stages, processes, and steps that a case follows from creation to resolution. For example, an insurance claim moves through create, review, approve, and resolve.
- **af_heart / stages:** Stages represent the major milestones of a case. That is, the points where the case changes hands or status. Each stage contains one or more processes, and each process contains steps. For example, a form to collect data or an automated email.
- **af_heart / data-page:** A data page, also called a declare page, retrieves data from a source, such as a database or a REST API, and caches it in memory. Pega 8.7 lets you scope data pages to a thread, requester, or node, which affects performance and freshness.
- **af_heart / sla:** A Service Level Agreement, or SLA, sets goals and deadlines for completing work. When an assignment passes its goal, its urgency increases by 10. When it passes the deadline, the case can escalate to a manager automatically.
- **af_heart / constellation:** Constellation is Pega's modern UI architecture. Instead of designing every screen by hand, you configure views, and Constellation renders them consistently with the design system, so apps stay accessible and upgrade-friendly.
- **af_heart / jargon:** Use the App Studio and Dev Studio workspaces together, configure the DCO in App Studio, then open the rule sets when rules and decision tables in Dev Studio. Check the tracer and the clipboard when a flow action fails.
- **af_heart / list-heading:** Key benefits of situational layer cake. Reuse rules across divisions. Specialize behavior by class, rule set, or circumstance. Reduce maintenance costs by about 30% in large organizations.
## Overseer verdict (2026-12-20, pass mark 9/10)
Code and machine eval: **9.0/10, PASS**. Outstanding gate: the human listening check below.

## Human check, round 1 (2026-12-20): FAIL
The user listened on Pega Academy:
- "Monotonous tone with a flat pitch, more robotic."
- "It loses the page's inbuilt structure."
- They wanted it "as a teacher explains to a student".

The Overseer re-scored the build at **5.5/10, FAIL**. The machine eval had passed text where a heading and its bullets run together in one breath (`list-heading` above).

## v0.2 rebuild (Overseer-approved plan)
- **Structure:** each sentence is tagged heading, list item, note or table cell. Timed pauses are played as silence:
  - 150 ms between sentences, 500 ms at a new paragraph
  - 900 ms before a top-level heading, 700 ms before a sub-heading, 350 ms after a heading
  - 300 ms between list items, 450 ms around notes

  Headings are read at ×0.92. Numbered lists say "Step N.", and notes say "Note." unless the text already has a label.
- **Second voice for headings and notes:** British female → George, British male → Emma, American female → Michael, American male → Heart.
- **Optional Teacher voice:** Chatterbox on an NVIDIA GPU, copying the chosen Kokoro voice, with exaggeration 0.55 (0.45 for headings), cfg 0.4 and temperature 0.8.
  - It prepares ahead, then plays, keeping at least 20 s buffered, with a time estimate shown in the widget.
  - If a sentence is more than 1 s late, Kokoro reads it instead. After 3 such misses in 20 sentences it switches to Kokoro for the rest.
  - It unloads Ollama from the GPU only with the user's consent, and only when memory is short.
- **New UI:** a draggable floating widget (closed shadow DOM) and word meanings on double-click (local Ollama, with the sentence as context).

### Evidence (real Chrome 158, live Pega Academy lessons)
| Check | Result |
|---|---|
| Teacher vs Kokoro pitch movement (pyin, 4 identical sentences) | spread **+57%**, 5–95% range **+69%** (target ≥ +25%) |
| Word errors, Teacher, all 29 sentences of case-lifecycle-design | **3.0%**, mostly spelling such as "lifecycle"; "+" was read as "pus", fixed to "plus" |
| Word errors, Kokoro vs Teacher (4 sentences) | 5.0% / 5.0% (only "life cycle" heard as "lifecycle") |
| Full Teacher lesson, cold, local AI loaded, consent on | first audio 53.6 s · 39/39 sentences in Teacher · 0 Kokoro fill-ins · unplanned silence p95 **15 ms** (max 16 ms) |
| Skip within a Teacher lesson | back: 26 ms · forward: 4 ms |
| Structure on 5 lessons | every content heading found; lists 100%; notes found; the only "missing" heading is the duplicate title in the side table of contents (skipped on purpose) |
| Collapsed-parts notice | video-player menu buttons no longer counted (old rule: 6 false positives, new: 0) |
| Widget, skip, drag, speed, word meanings (13 checks) | all PASS · meaning: ~10 s cold, ~1 s warm |
| Unit tests | 14/14 |

Known gaps:
- Pega's image hotspots ("click the + icons") hide their text, so it isn't read. This is the likeliest remaining cause of "lost structure".
- Coverage on the SLA lesson is ~86%, put down to its video player; this hasn't been spot-checked.
- The Kokoro-vs-Teacher A/B preview hasn't been built.

## Overseer verdict v0.2 (2026-12-20, pass mark 9/10)
Round 1: 8.0 with 5 must-fixes. All were fixed and evidenced above.

**Code: 9.0/10, PASS**

| Criterion | Score |
|---|---|
| Gist | 9 |
| Voice | 8.5 (provisional) |
| Structure | 9 |
| Reliability | 9 |
| Setup | 7.5 |

The product gate stays open until the human re-listen.

## Human check, round 2 (pending)
Do a blind A/B of Kokoro (structured) vs Teacher on an unseen lesson (data-pages/v6), about 3 minutes each. Record:
1. Section starts and list steps are easy to follow (yes/no)
2. Teacher "sounds like someone explaining", rated /5 (needs ≥ 4)
3. The second voice for headings and notes helps (yes/no)
4. No stalls, and no jarring switch from Teacher to Kokoro (yes/no)
5. Pega terms misheard:
6. Complaint 1 in your own words: was it Chrome Reading mode, or this extension? Is the remaining gap the image hotspots?

If item 2 fails, tune exaggeration and cfg (try 0.65 and 0.3); don't rebuild.

## v0.3: Teacher voice switched to Chatterbox Turbo (2026-12-20)
User feedback after round 2: still sounds "the same". Tried open-source voices on the same 12-sentence Pega passage
(details in docs/competitor-gaps.md): Kokoro pitch spread 3.83 st, old Chatterbox 4.25, **Chatterbox Turbo 5.27**,
Qwen3-TTS VoiceDesign 4.23 (but 2.6x slower than real time on this GPU). Whisper word error 0-1.2% for all.
Turbo (MIT, 350M) is ~2x faster than the old Teacher (0.54 vs ~1.0 s of work per s of audio).

Changes and fixes found while testing:
- Teacher engine = ChatterboxTurboTTS; the voice reference is prepared once per voice, not per sentence.
- **Bug fixed:** on Windows `torch.cuda.mem_get_info()` reported 2.9 GB free on a full card, so the Teacher loaded
  on top of Ollama and stayed ~3x slower (spilled to shared memory). Free memory is now read from `nvidia-smi`,
  and after unloading Ollama the server waits until the memory is really free.
- **Bug fixed:** a Teacher clip that failed with a non-503 error left playback stuck on "Preparing" forever.
  It is now retried once, then that sentence is read by Kokoro.
- `--get-teacher` downloads the model once (the server runs offline otherwise) with a clear message if missing.

E2E (real Chrome, case-lifecycle lesson, 29 sentences, local AI loaded first):
| Check | Result |
|---|---|
| No consent: local AI left loaded, Teacher declines with hint, Kokoro reads | PASS |
| Consent, cold start: first audio | 56.5 s (warm model: 23 s; old Teacher: 48-54 s) |
| Teacher sentences / Kokoro fill-ins | 39/39, 0 |
| p95 / max unplanned silence | 16 ms / 21 ms |
| Skip back / skip forward | 37 ms / 20 ms |

## v0.4: word-by-word highlight + Pega hotspot pictures (2026-12-20)
- Word highlight: server sends each word's start time (`X-ReadAlong-Words`); the page matches spoken words to page
  words (handles "plus" for "+", "for example" for "e.g.", added "Step 2.") and paints the word inside a light
  sentence tint. Kokoro timings come from the model; the Teacher (no timings of its own) borrows Kokoro's rhythm for
  the same sentence, stretched onto its speech.
- Pictures: Pega's "click the + icons" images are H5P ImageHotspots; their text is in the page's settings JSON.
  Read as "This picture has N points to explore. Point 1. …" at the picture's place, with a ring drawn around it
  (in the widget's own layer). The "This content is now archived…" banner is skipped.

| Check (real Chrome, routing-work lesson; Whisper small.en for timing) | Result |
|---|---|
| Hotspot picture announced in reading order / points read | index 30 of 40 / 3 of 3 |
| Ring on the picture / picture scrolled on screen (2 runs) | within 4 px / PASS |
| Page words lit (fully read sentences) / steps forward | 27/32 / 30/30 |
| Kokoro word timing vs audio | median 50 ms, p90 190 ms, 95% within 250 ms |
| Teacher word timing vs audio | median 100 ms, p90 350 ms, 81% within 250 ms (length guess: 66%) |
| Chrome built-in Google voice | gives no word events: sentence highlight only |
| Widget regression (t8b) | 11/11 non-AI checks PASS; "next section" now also stops at pictures |
| Unit tests | 14/14 |

Overseer: **9/10 PASS**, no must-fixes. Applied its suggestions: no storage read per word, no strong-to-light
flicker, scroll to a picture only when it starts, short words don't jump ahead, H5P data re-read until found.
Open: Teacher timing p90 350 ms; OCR for text that really is inside image pixels.
