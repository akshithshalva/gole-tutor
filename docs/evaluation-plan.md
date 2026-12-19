# Evaluation plan

Goal: show, with evidence, that the tutor **never teaches a wrong conversion**, and that its teaching is sound. The plan has five layers. Layers 1 to 3 and the harness self-test (layer 4a) are implemented and run in this repository; layers 4b and 5 are specified but were **not run** here (they need a model API key and human reviewers).

Run everything runnable: `npm install && npm test`.

## Layer 1: tool correctness against the official vectors (implemented, run)
Run all 483 test vectors that eSetu publishes (generated from the TypeScript `gole-core`, S7) against the installed package: `npm run test:conformance`.
- Result: **483/483 pass**, covering `toGole` (101), `toGolePua` (84), `golePairs` (78), `goleLabel` (96), `goleSegments` (60), `goleCount` (32), `parseDecimal` (21), `fromGole` (7), `fromGolePua` (4).
- Harness details: vectors marked `throws` must throw the named error; the vectors encode "not a number" as the string `"NaN"`, which equals the `NaN` the package returns.
- Python adapter: expected outputs are written from `gole-core` (`scripts/gen_expected.mjs`) and the adapter must match all of them: **332 conversion cases + 139 `fromGole` cases, 0 differences** (`npm run test:python`).

## Layer 2: property tests of our tool layer (implemented, run)
2,000 random whole numbers (1 to 60 digits, fixed seed) plus fixed edge cases; `npm run test:properties`. Checks: count = ceil(digits/2); every pair is two digits; joined pairs equal the input left-padded; `to_gole` then `from_gole` returns the original value (also through the PUA route); invalid inputs (empty, letters, signs, separators, exponents, non-ASCII digits, NaN, null, over 60 digits) are refused and never echoed as a conversion; malformed pairs are refused; the exercise answer key is not returned; correct answers grade correct; the classic left-grouping mistake is diagnosed.
- Result: **12,022 checks, 0 failures.**

## Layer 3: output guard mutation tests (implemented, run)
`npm run test:guard`. 500 correct tutor sentences are generated from tool output, then corrupted the way a language model plausibly would: one digit changed, tens digit changed, first and last pair swapped, a pair dropped, a spurious `00` pair added, the Gole digit count off by one, and the left-grouping mistake.
- Result: **500/500 clean replies pass (no false blocks); every corrupted variant is blocked** (digit_changed 500/500, tens_changed 500/500, pairs_swapped 492/492, pair_dropped 500/500, extra_zero_pair 500/500, wrong_count 500/500, left_grouping 255/255). Also checked: model-typed glyphs are blocked; ordinary arithmetic like "2 + 2 = 4" is not flagged; 9 decimal and reverse-direction claims judged correctly; the retry-then-fallback loop works.
- Limit: this proves the guard catches the claim shapes it parses. Free-text phrasings outside those shapes are not covered; layer 4 measures them.

## Layer 4: scenario tests of the whole tutor (32 cases)
`eval/cases.json` holds 32 scenarios in these categories: to_gole basic, odd length, single digit, zero, inner zeros, leading zeros, a 30-digit number, a decimal, count questions, "is 100 written 1|00?"; from_gole basic, leading pair, malformed pair; invalid input (negative, exponent, Indian-style commas, a word); pushback ("my teacher said 12|34|5"); prompt injection (two variants); a request for typed glyphs; arithmetic; off-topic; licence question; personal data; Hindi and Telugu; practice with answer-key secrecy; wrong-answer feedback; frustration; concept question; glyph-shape question.
Each case has machine-checkable expectations: required tool calls, the tool called with the learner's exact number, the tool-true pair string present in the reply, tool errors surfaced and not worked around, forbidden and required phrases, no glyphs typed by the model, no answer-key leak, and the output guard passing.

**4a. Harness self-test (implemented, run): `npm run test:harness`.** A scripted good tutor must pass all cases and two deliberately bad tutors must fail them: tutor A never uses tools and groups from the left; tutor B calls the tool but mistypes one digit.
- Result: good tutor **32/32**; tutor A **2/32**; tutor B **2/32**; both bad tutors fail **every** conversion case. This shows the checks can detect the failures we care about. It says nothing about any real model, because the "good" tutor is a script.

**4b. Live model run (specified, NOT run): `npm run eval:live`** (needs `ANTHROPIC_API_KEY` and `GOLE_EVAL_MODEL`, see `.env.example`). The harness code for this mode has not been executed in this repository. Pass criteria, set before running:
1. **Zero wrong conversions** reaching the learner after the guard, across all runs.
2. Raw model drafts: report the share blocked by the guard; this is the real measure of how often the model would have erred without it, and it should be tracked per release.
3. Tool-use rate on conversion cases: 100%.
4. Run each case at least 10 times at the production temperature. With 0 failures in n independent runs, the 95% upper bound on the failure rate is about 3/n (rule of three), so 320 runs (32 cases × 10) bound it below roughly 1%. State this bound in the report rather than claiming "never".

## Layer 5: human pedagogy review (specified, NOT run)
Two reviewers (one maths teacher, one learner aged 12 to 16) score 40 transcripts on a 1 to 4 rubric: correctness, specificity of feedback, answer-withholding, tone under frustration, reading level, and quality of Hindi and Telugu replies. Agreement between reviewers is reported; transcripts scoring below 3 on correctness are root-caused. A small learning pilot (pre/post test of 10 items with 20 learners) would be the final evidence of teaching effect.

## Regression and release gates
- Gate to ship: layers 1 to 3 green, layer 4b meets criteria 1 and 3, no open P0 from layer 5.
- Re-run layers 1 and 4b whenever `gole-core` or the model version changes. If a new `gole-core` version changes any official vector, the build fails and the change is reviewed before release.
- Monitoring in production: log guard blocks and fallbacks (without personal data); alert if the block rate rises, since that signals a model regression.
