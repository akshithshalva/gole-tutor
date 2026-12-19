# gole-ml-genai-genai-tutor-that-teaches

Design and tested tool layer for **Gole Guide**, an AI tutor that teaches students to read and write numbers in the Gole Number System (base 100). The language model never computes a conversion: every conversion goes through the official `@gole-number-system/gole-core` package, and a guard re-checks every reply before a learner sees it.

> Gole Number System™ by eSetu Solutions Pvt. Ltd. – https://esetu.in

(Repository name follows the brief's example; replace the profile code if yours differs.)

## What is here
| Path | What |
|---|---|
| `docs/design.md` | Design document: user journey, architecture, tools, pedagogy, safety |
| `prompts/system_prompt.md` | The tutor's system prompt |
| `src/toolSchemas.json` | Tool definitions given to the model |
| `src/goleTools.mjs` | Tool layer: input validation + calls to gole-core + grading |
| `src/guard.mjs`, `src/orchestrator.mjs` | Output guard and the retry/fallback loop |
| `docs/evaluation-plan.md` | Five-layer evaluation plan, with results for what was run |
| `docs/risks.md` | Risks and mitigations |
| `docs/sources.md` | Every source, observed package behaviour, and assumptions A1 to A7 |
| `eval/`, `tests/`, `scripts/` | Test runners, 32 scenario cases, vector fetch and generation |
| `python/gole.py` | Small Python adapter mirroring gole-core function names |

## Setup
Needs Node 20 or later (tested on 22.23.5), Python 3 (tested with 3.x on Linux), `curl`, and internet access for the first run.
```
npm install
npm test
```
`npm test` downloads eSetu's published test vectors (not committed, because their licence was not verified), regenerates expected outputs from gole-core, and runs every layer below. The optional live-model run needs a key: copy `.env.example`, fill in `ANTHROPIC_API_KEY` and `GOLE_EVAL_MODEL`, then `npm run eval:live`. No secrets are stored in this repository.

## Gole packages used
| Package | Version | Licence | Used for |
|---|---|---|---|
| `@gole-number-system/gole-core` | 1.0.0 (pinned) | MIT | all conversion, pairs, counts, labels, PUA text |
| `@esetu-solutions/gole-number-system-fonts` | 1.0.2 (**not installed**) | "SEE LICENSE IN LICENSE.md" | not bundled; a front end would load it unmodified |
| Python | no official package listed | n/a | `python/gole.py` adapter (padding and pairing only, verified against gole-core) |

Note: eSetu's `gole-js-usecases` README (copy retrieved 2026-12-16) says `gole-core` is not yet separate on npm, but npm lists 1.0.0 (checked 2026-12-19). We use the npm package and record the discrepancy.

## Results (what was actually run, 2026-12-19)
| Layer | Command | Result |
|---|---|---|
| 1. Official vectors vs gole-core | `npm run test:conformance` | 483/483 pass |
| 1. Python adapter vs gole-core | `npm run test:python` | 332 conversion + 139 fromGole cases, 0 differences |
| 2. Tool-layer properties | `npm run test:properties` | 12,022 checks, 0 failures |
| 3. Guard mutation tests | `npm run test:guard` | 500/500 clean replies pass; every corrupted variant blocked; retry and fallback work |
| 4a. Harness self-test (scripted tutors) | `npm run test:harness` | good tutor 32/32; two bad tutors 2/32 each, failing every conversion case |
| 4b. Live model | `npm run eval:live` | **not run** (needs API key); harness code untested against a real API |
| 5. Human review and pilot | n/a | **not run** |

So this repository demonstrates deterministic conversion, a verified guard, and an evaluation design. It does **not** yet show how a real model behaves; layer 4b is the test for that, with the pass criteria set in `docs/evaluation-plan.md`.

## Known limits
- Scope is plain non-negative numbers with at most one decimal point (assumption A1); no signs, separators, dates, clocks or mixed text, although gole-core supports some of them.
- Reading decimals back is not taught (A7). Extra leading `00` pairs are treated as non-canonical (A4). The "main shape = tens digit, modifier = units digit" explanation comes from eSetu's usecases README, not from the package docs (A3).
- The guard checks claim shapes it can parse; it is a safety net behind the tool rule, not a proof.
- No front end is included; the PUA text and ligature text are returned for a UI to render with the unmodified GoleStandard font.
- The Community Licence full text and the Kaggle dataset page could not be retrieved in this session, so those licences were **not** checked; the font-licence summary comes from the pub.dev package page. Read the licence before any deployment, and write to legal@esetu.in for commercial use above the stated turnover threshold.
- Hindi and Telugu quality is unreviewed by native speakers.

## Licence
Code and documents: MIT (see `LICENSE`). The Gole Number System, its symbols and the GoleStandard fonts belong to eSetu Solutions Pvt. Ltd. under the Gole Number System Community Licence (https://www.esetu.in/gole-number-system/licence). No font files are included here.
