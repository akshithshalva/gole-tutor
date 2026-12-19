# Sources and assumptions

Every external fact in this repository comes from one of the sources below (accessed 2026-12-19).

## Sources
| # | Source | Used for |
|---|---|---|
| S1 | Assignment brief, "A GenAI tutor that teaches Gole" (eSetu Solutions) | Task, required tools, licence and submission rules |
| S2 | npm registry metadata for `@gole-number-system/gole-core` 1.0.0 (MIT), `@gole-number-system/gole-js` 1.0.0 (MIT), `@esetu-solutions/gole-number-system-fonts` 1.0.2 ("SEE LICENSE IN LICENSE.md"), read with `npm view` | Package versions and licences |
| S3 | `gole-core` package files (README, `dist/index.d.ts`) and behaviour observed by running it | API names, edge-case behaviour (section "Observed behaviour") |
| S4 | pub.dev `gole_core` 1.0.0 page, changelog and licence (https://pub.dev/packages/gole_core) | Padding rules, `fromGole` returns NaN for "not one number", MIT scope note |
| S5 | pub.dev `gole_number_system_fonts` 1.0.0 (https://pub.dev/packages/gole_number_system_fonts) and its documentation page | Ligature vs PUA builds, PUA range U+E441..U+E4A4, attribution line, "no changes" rule, licence summary |
| S6 | eSetu `gole-js-usecases` README (https://github.com/gole-number-system/gole-js-usecases) | "main shape = tens digit, modifier = units digit" explanation, note that `gole-core` was described there as not yet on npm as a separate package, existence of a Python `gole.py` in that repo, attribution line |
| S7 | `gole-flutter` repo README and `test_vectors/gole_vectors.json` (https://github.com/gole-number-system/gole-flutter) | 483 official test vectors, described as generated from the TypeScript `gole-core` |
| S8 | Research paper cited by S6: Revelly R., "Rise of the Gole Number System", Indian Journal of Advanced Mathematics 5(1), 43-46, 2025, doi 10.54105/ijam.A1194.05010425 | Referenced only; not read in full |

Not read: the esetu.in pages and the Kaggle dataset page could not be fetched in this session (site blocked or not returned by search), so the Community Licence full text and the Kaggle dataset licence were **not** checked. The licence summary comes from S5 only. This repository uses no Kaggle images.

## Observed behaviour of `@gole-number-system/gole-core` 1.0.0 (S3, run locally)
- `toGole("123")` returns padded digits `"0123"` (the ligature font draws the pairs); it does not return symbols.
- `toGole("12.5")` returns `"12.50"`; `toGole("007")` returns `"0007"`.
- Junk is echoed rather than rejected: `toGole("abc")` returns `"abc"`, `toGole("")` returns `""`, `toGole(null)` returns `"null"`, `toGole(NaN)` returns `"NaN"`. Hence our input validation.
- `toGole("1,234")` and `toGole("1,23,456")` strip the commas; `toGole("+5")` returns `"+05"`; `toGole("1e3")` returns `"1000"`.
- `golePairs("abc")` returns `[]` and `goleCount("abc")` returns `0`.
- `fromGole("abc")` and `fromGole("")` return NaN; `fromGole("01 23")` returns 123 (spaces tolerated).
- `fromGolePUA` passes unknown characters through unchanged; `pairsToPUA` takes a padded digit string, not an array.
- `decimals: -1` throws `RangeError` (matches the official vectors).
- All 483 official vectors pass against the installed package (`npm run test:conformance`).

## Assumptions (where the official material is silent)
- **A1** The tutor only accepts plain non-negative numbers with at most one decimal point. Signs, grouping separators, exponents, dates and mixed text are refused at the tool layer, even though `gole-core` handles some of them, because the brief's learning goal is reading and writing numbers and we did not want to teach behaviour we could not verify against eSetu's own wording.
- **A2** Gole digits written as text are two-digit groups (`12|34`). A single-digit or three-digit group is treated as malformed, not as a value.
- **A3** Main = tens digit, modifier = units digit is taken from S6 and attributed as "eSetu's published explanation". The package docs do not state it.
- **A4** Extra leading `00` pairs (e.g. `00|12`) read as the same number as `12` but are flagged as not canonical. Official material does not say whether such text is "valid".
- **A5** `fromGole` on text with an odd number of whole-part digits is unspecified in the official docs; the Python adapter returns NaN, and the Node tool layer does not forward such input.
- **A6** The 60-digit cap is ours, not the package's (S4 says a 40-digit number keeps all digits).
- **A7** Reading back Gole decimals is not supported by the tutor: `12.50` cannot be told apart from `12.5` once padded, so only writing decimals is taught.
