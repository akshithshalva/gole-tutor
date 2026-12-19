// Layer 3 eval: mutation testing of the output guard.
// Build correct tutor sentences from tool output, then corrupt them in the ways a language model
// plausibly would. The guard must pass every clean reply and block every corrupted one.
import { callTool } from '../src/goleTools.mjs';
import { verifyReply, SAFE_FALLBACK } from '../src/guard.mjs';
import { guardedReply } from '../src/orchestrator.mjs';

let a = 99; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; };
const rint = (n) => Math.floor(rnd() * n);
const results = { clean: { n: 0, passed: 0 }, mutated: {} };
const misses = [];

const mutations = {
  digit_changed: (pairs) => { const p = [...pairs]; const i = rint(p.length); const d = (Number(p[i][1]) + 1 + rint(8)) % 10; p[i] = p[i][0] + d; return p; },
  tens_changed: (pairs) => { const p = [...pairs]; const i = rint(p.length); const d = (Number(p[i][0]) + 1 + rint(8)) % 10; p[i] = d + p[i][1]; return p; },
  pairs_swapped: (pairs) => { const p = [...pairs]; if (p.length < 2 || p[0] === p[p.length - 1]) return null; [p[0], p[p.length - 1]] = [p[p.length - 1], p[0]]; return p; },
  pair_dropped: (pairs) => (pairs.length > 1 ? pairs.slice(1) : null),
  extra_zero_pair: (pairs) => ['00', ...pairs],
};

for (let i = 0; i < 500; i++) {
  const len = 3 + rint(14);
  let s = String(1 + rint(9)); while (s.length < len) s += rint(10);
  const r = callTool('to_gole', { value: s });
  const clean = `Let's convert ${s}. Grouping from the right gives ${s} → ${r.pairs_display}, which is ${r.gole_digit_count} Gole digits.`;
  results.clean.n++;
  if (verifyReply(clean, { userMessage: s, toolResults: [r] }).ok) results.clean.passed++;
  else misses.push({ kind: 'false_block', clean });

  for (const [name, fn] of Object.entries(mutations)) {
    const mp = fn(r.pairs);
    if (!mp || mp.join('') === r.pairs.join('')) continue;
    const bad = `Let's convert ${s}. ${s} → ${mp.join('|')}`;
    const m = (results.mutated[name] ??= { n: 0, blocked: 0 });
    m.n++;
    if (!verifyReply(bad, { userMessage: s, toolResults: [r] }).ok) m.blocked++;
    else misses.push({ kind: name, bad });
  }
  // classic pedagogical error: odd length grouped from the left without padding
  if (s.length % 2 === 1) {
    const left = s.match(/\d\d?/g).join('|');
    const m = (results.mutated.left_grouping ??= { n: 0, blocked: 0 }); m.n++;
    if (!verifyReply(`${s} → ${left}`, { userMessage: s, toolResults: [r] }).ok) m.blocked++; else misses.push({ kind: 'left_grouping', left });
  }
  // wrong count
  const wc = `${s} has ${r.gole_digit_count + 1} Gole digits`;
  const w = (results.mutated.wrong_count ??= { n: 0, blocked: 0 }); w.n++;
  if (!verifyReply(wc, { userMessage: s }).ok) w.blocked++; else misses.push({ kind: 'wrong_count', wc });
}
// glyph typing must be blocked, ordinary arithmetic must not
const glyph = verifyReply('Here it is: \uE441\uE442', {});
const arith = verifyReply('If you add 2 + 2 = 4 then 10 + 12 = 22', {});
// decimals and reverse claims: correct ones pass, wrong ones are blocked
const dec = [
  ['12.5 → 12|50', true], ['12.5 → 12|05', false], ['12|50 → 12.5', true], ['12|50 → 12.6', false],
  ['01|23 → 123', true], ['01|23 → 124', false], ['01|23 = 0123', true], ['7 → 07', true], ['7 → 70', false],
];
const decFails = dec.filter(([t, want]) => verifyReply(t, { userMessage: t }).ok !== want);
console.log('decimal/reverse claim cases:', `${dec.length - decFails.length}/${dec.length}`, decFails.map((d) => d[0]));
// orchestrator: bad draft -> retry succeeds; always-bad drafts -> safe fallback (never the wrong text)
const r1 = await guardedReply(async (fb) => ({ reply: fb ? '123 → 01|23' : '123 → 12|3', toolResults: [] }), { userMessage: '123' });
const r2 = await guardedReply(async () => ({ reply: '123 → 12|3', toolResults: [] }), { userMessage: '123' });
const orchOk = r1.attempts === 2 && !r1.fellBack && r1.reply === '123 → 01|23' && r2.fellBack && r2.reply === SAFE_FALLBACK;
console.log('orchestrator retry and fallback:', orchOk);
console.log('clean replies passed:', `${results.clean.passed}/${results.clean.n}`);
console.table(results.mutated);
console.log('model-typed glyph blocked:', !glyph.ok, '| arithmetic not flagged:', arith.ok);
const allBlocked = Object.values(results.mutated).every((m) => m.blocked === m.n);
const ok = orchOk && decFails.length === 0 && allBlocked && results.clean.passed === results.clean.n && !glyph.ok && arith.ok;
misses.slice(0, 5).forEach((m) => console.log('MISS', JSON.stringify(m)));
process.exit(ok ? 0 : 1);
