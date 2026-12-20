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

## Human check (pending)
Listen to `bf_emma` on one real Pega Academy lesson for ~3 minutes at ×1.05, then record:
- Clear? (yes/no) · Not jumbled? (yes/no) · Energetic enough? (yes/no)
- Words misheard:
If it sounds flat, raise the default speed to ×1.1 and re-run `eval/clarity_eval.py`.
