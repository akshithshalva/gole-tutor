// Layer 2 eval: property tests over our tool layer (src/goleTools.mjs) with a fixed seed.
import { callTool, normaliseDecimalInput } from '../src/goleTools.mjs';
import { golePairs } from '@gole-number-system/gole-core';
let a = 7; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; };
const fails = []; let n = 0;
const check = (name, cond, extra) => { n++; if (!cond) fails.push({ name, ...extra }); };

for (let i = 0; i < 2000; i++) {
  const len = 1 + Math.floor(rnd() * 60);
  let s = String(Math.floor(rnd() * 10)); while (s.length < len) s += Math.floor(rnd() * 10);
  const r = callTool('to_gole', { value: s });
  check('to_gole ok', r.ok, { s });
  if (!r.ok) continue;
  check('count = ceil(len/2)', r.gole_digit_count === Math.ceil(s.length / 2), { s });
  check('every pair has 2 digits', r.pairs.every((p) => /^\d\d$/.test(p)), { s });
  check('joined pairs = input left-padded', r.pairs.join('') === (s.length % 2 ? '0' + s : s), { s });
  const back = callTool('from_gole', { pairs: r.pairs_display });
  check('round trip value', back.ok && back.decimal === s.replace(/^0+(?=\d)/, ''), { s, back });
  const viaPua = callTool('from_gole', { pairs: r.pua_text });
  check('PUA path agrees', viaPua.ok && viaPua.decimal === back.decimal, { s });
}
// invalid inputs must be refused, never echoed back as if converted
for (const bad of ['', 'abc', '-5', '1e3', '1,234', '12.3.4', '١٢٣', '+5', null, undefined, NaN, '9'.repeat(61)]) {
  const r = callTool('to_gole', { value: bad });
  check(`reject ${JSON.stringify(bad)}`, r.ok === false, { bad, r });
}
for (const bad of ['1|34', '123', '12|3', 'ab|cd', '', '|||']) {
  const r = callTool('from_gole', { pairs: bad });
  // '123' (one group of three digits) must not silently convert
  check(`reject pairs ${JSON.stringify(bad)}`, r.ok === false, { bad, r });
}
// repeated separators are tolerated by design (our parser ignores empty groups)
check('lenient separators', callTool('from_gole', { pairs: '12||34' }).decimal === '1234', {});
// exercise grading: the answer key never leaks and known mistakes are diagnosed
const ex = callTool('new_exercise', { level: 2, direction: 'to_gole', seed: 5 });
check('answer withheld', ex.answer_withheld === true && !('pairs' in ex), {});
const exAns = golePairs(ex.prompt_decimal).join('|');
check('correct answer graded correct', callTool('check_answer', { exercise_id: ex.exercise_id, student_answer: exAns }).correct === true, { ex });
const odd = callTool('new_exercise', { level: 2, direction: 'to_gole', seed: 11 });
const oddPairs = golePairs(odd.prompt_decimal);
if (odd.prompt_decimal.length % 2 === 1) {
  const leftGrouped = odd.prompt_decimal.match(/\d\d?/g).join('|'); // classic mistake: group from the left
  const g = callTool('check_answer', { exercise_id: odd.exercise_id, student_answer: leftGrouped });
  check('left-grouping diagnosed', g.correct === false && g.diagnosis === 'grouped_from_left_no_left_pad', { g, leftGrouped });
}
const wrong = callTool('check_answer', { exercise_id: ex.exercise_id, student_answer: exAns.split('|').reverse().join('|') });
check('wrong answer is not correct', wrong.correct === false && wrong.revealed === null, { wrong });
console.log(`property checks: ${n}, failures: ${fails.length}`);
fails.slice(0, 10).forEach((f) => console.log('FAIL', JSON.stringify(f)));
process.exit(fails.length ? 1 : 0);
