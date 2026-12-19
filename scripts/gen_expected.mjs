// Writes expected outputs from the OFFICIAL gole-core package to JSON, so the Python
// adapter can be checked against it (the method suggested in the assignment brief).
import { writeFileSync, mkdirSync } from 'node:fs';
import { toGole, golePairs, goleCount, fromGole } from '@gole-number-system/gole-core';

const ints = ['0','1','7','9','10','12','99','100','123','999','1000','12345','123456','1234567',
  '00','007','0012','9007199254740993','123456789012345678901234567890','1863486135148634156',
  '100000','2026','20261219'];
const decimals = ['0.5','12.5','12.50','1.005','4.5','123.456','0.07','100.1','3.14159'];
// pseudo-random corpus, fixed seed so the file is reproducible
let a = 42; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; };
const random = [];
for (let i = 0; i < 300; i++) {
  const len = 1 + Math.floor(rnd() * 40);
  let s = ''; for (let j = 0; j < len; j++) s += Math.floor(rnd() * 10);
  random.push(s);
}
const cases = [...ints, ...decimals, ...random].map((v) => ({
  input: v,
  toGole: toGole(v),
  golePairs: golePairs(v),
  goleCount: goleCount(v),
}));
// fromGole is only compared where a double is exact (<= 15 digits), plus junk inputs.
const readBack = [...ints, ...decimals, ...random].filter((v) => v.replace('.', '').length <= 15)
  .map((v) => ({ input: toGole(v), fromGole: fromGole(toGole(v)) }));
const junk = ['', 'abc', '1.2.3'].map((v) => ({ input: v, fromGole: fromGole(v) }));
mkdirSync('tests/data', { recursive: true });
writeFileSync('tests/data/expected_from_gole_core.json', JSON.stringify({
  generatedBy: '@gole-number-system/gole-core@1.0.0', cases, fromGoleCases: [...readBack, ...junk],
}, null, 1));
console.log(`wrote ${cases.length} conversion cases and ${readBack.length + junk.length} fromGole cases`);
