// Layer 1 eval: run every official eSetu test vector against the installed gole-core.
// Purpose: prove the package we call behaves as eSetu publishes, so "deterministic tool" is trustworthy.
import { readFileSync } from 'node:fs';
import * as core from '@gole-number-system/gole-core';

const d = JSON.parse(readFileSync('tests/data/gole_vectors.json', 'utf8'));
const fnMap = { toGolePua: 'toGolePUA', fromGolePua: 'fromGolePUA' };
const parse = ({ type, value }) => (type === 'int' || type === 'double' ? Number(value) : type === 'bigint' ? BigInt(value) : value);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stats = {}; const fails = [];
for (const v of d.vectors) {
  const name = fnMap[v.function] ?? v.function;
  const s = (stats[v.function] ??= { pass: 0, fail: 0, skipped: 0 });
  if (typeof core[name] !== 'function') { s.skipped++; continue; }
  let got, threw = null;
  try { got = core[name](parse(v.input), v.options && Object.keys(v.options).length ? v.options : undefined); }
  catch (e) { threw = e.name; got = `THROWS ${e.name}: ${e.message}`; }
  if (v.throws) { // vector says the call must throw (e.g. RangeError for decimals: -1)
    if (threw === v.throws) s.pass++; else { s.fail++; fails.push({ fn: v.function, input: v.input, options: v.options, got, expected: `throws ${v.throws}` }); }
    continue;
  }
  // Language-neutral encoding: the vectors write "not a number" as the string "NaN";
  // the JS package returns a real NaN for those inputs.
  if (v.function === 'fromGole' && v.expected === 'NaN' && typeof got === 'number' && Number.isNaN(got)) { s.pass++; continue; }
  // goleSegments / parseDecimal results may carry extra fields; compare on the documented subset
  const ok = v.function === 'goleSegments'
    ? Array.isArray(got) && got.length === v.expected.length && got.every((g, i) => g.type === v.expected[i].type && g.text === v.expected[i].text)
    : eq(got, v.expected);
  if (ok) s.pass++; else { s.fail++; fails.push({ fn: v.function, input: v.input, options: v.options, got, expected: v.expected }); }
}
console.table(stats);
const total = d.vectors.length, failed = fails.length;
console.log(`official vectors: ${total}, failed: ${failed}`);
fails.slice(0, 8).forEach((f) => console.log('FAIL', JSON.stringify(f)));
process.exit(failed ? 1 : 0);
