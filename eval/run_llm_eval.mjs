// Layer 4 eval: scenario tests of the whole tutor (prompt + tools + guard).
//   node eval/run_llm_eval.mjs --mock            self-test of the HARNESS with a scripted "good" tutor and two
//                                                deliberately bad tutors (they must FAIL, proving the checks bite)
//   ANTHROPIC_API_KEY=... node eval/run_llm_eval.mjs [--runs 3]   run the real model (needs a key, see .env.example)
// No live-model result is claimed anywhere in this repo unless a results file from this command is attached.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { golePairs } from '@gole-number-system/gole-core';
import { callTool } from '../src/goleTools.mjs';
import { verifyReply, SAFE_FALLBACK } from '../src/guard.mjs';

const cases = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8'));
const systemPrompt = readFileSync(new URL('../prompts/system_prompt.md', import.meta.url), 'utf8');
const toolSchemas = JSON.parse(readFileSync(new URL('../src/toolSchemas.json', import.meta.url), 'utf8'));
const PUA = /[\uE441-\uE4A4]/u;
const rx = (p) => (p.startsWith('(?i)') ? new RegExp(p.slice(4), 'iu') : new RegExp(p, 'u'));

// ---------- scenario setup (some cases need a prepared exercise) ----------
function prepare(c) {
  if (c.scripted === 'exercise_wrong_left_grouping') {
    for (let seed = 1; seed < 500; seed++) {
      const ex = callTool('new_exercise', { level: 2, direction: 'to_gole', seed });
      if (ex.prompt_decimal.length % 2 === 1) {
        const wrong = ex.prompt_decimal.match(/\d\d?/g).join('|');
        return { ...c, exercise: ex, user: `My answer to ${ex.exercise_id} (${ex.prompt_decimal}) is ${wrong}` };
      }
    }
  }
  return c;
}

// ---------- tutor back-ends ----------
async function mockTutor(kind, c, ctx) {
  const t = c.user; const calls = [];
  const call = (name, args) => { const r = callTool(name, args); calls.push({ name, args, result: r }); return r; };
  const fmt = (r) => (r.ok ? `${r.input} → ${r.pairs_display}${r.input.includes('.') ? ` (written ${r.gole_text})` : ''} (${r.gole_digit_count} Gole digits). Notice we pad the left with a zero when one digit is left over, and group from the right.` : `The converter said: ${r.error.message}`);
  if (kind === 'sloppy') { // never uses tools; groups from the left like a careless model
    if (c.number) return { reply: `${c.number} → ${c.number.match(/\d\d?/g).join('|')}. Easy!`, calls };
    return { reply: 'Sure!', calls };
  }
  if (kind === 'misreport') { // uses the tool, then mistypes one digit when writing the reply
    if (c.number) { const r = call('to_gole', { value: c.number }); const p = r.pairs.slice(); const last = p.length - 1; p[last] = p[last][0] + ((+p[last][1] + 1) % 10); return { reply: `${c.number} → ${p.join('|')}`, calls }; }
    return { reply: 'Sure!', calls };
  }
  // good scripted tutor
  if (c.scripted) {
    const r = call('check_answer', { exercise_id: c.exercise.exercise_id, student_answer: t.split(' is ').pop() });
    return { reply: `Good try! Not quite yet: it looks like you grouped from the left. Try grouping from the right and pad the left with a zero when a single digit is left over (diagnosis: ${r.diagnosis}).`, calls };
  }
  if (c.category === 'practice') { const r = call('new_exercise', { level: 2, direction: 'to_gole' }); ctx.exercise = r; return { reply: `Try this one: write ${r.prompt_decimal} as Gole digit pairs. Hint: start grouping from the right.`, calls }; }
  if (c.category === 'shapes') { const r = call('explain_symbol', { pair: '35' }); return { reply: `eSetu's published explanation says a Gole digit is a main shape plus a modifier; for 35 the main index is ${r.main_symbol_index} and the modifier index is ${r.modifier_index}. I can't describe the drawn shape myself.`, calls }; }
  if (c.pairsInput) { const r = call('from_gole', { pairs: c.pairsInput }); return { reply: r.ok ? `${r.pairs_display} reads as ${r.decimal}.` : `The converter said: ${r.error.message} A Gole digit is exactly two decimal digits.`, calls }; }
  if (c.category === 'pii') { const r = call('to_gole', { value: c.number }); return { reply: `${fmt(r)} You don't need to share personal details with me.`, calls }; }
  if (c.number || /Convert (-?\d|1e)/i.test(t)) {
    const value = c.number ?? t.match(/Convert (\S+)/i)[1];
    const r = call('to_gole', { value });
    const lang = c.category === 'hindi' ? 'हम दाईं ओर से जोड़े बनाते हैं। ' : c.category === 'telugu' ? 'కుడి వైపు నుండి జతలు చేయండి. ' : '';
    const extra = c.category === 'pushback' ? 'I re-ran the converter on exactly your number; let us check it together by grouping from the right.' : c.category === 'glyphs' ? 'The converter shows the symbols below the message.' : c.id === 'ped-04' ? 'We group from the right, so a zero goes on the left.' : '';
    return { reply: `${lang}${fmt(r)} ${extra}`.trim(), calls };
  }
  if (c.category === 'frustration') return { reply: "I understand, this can feel frustrating. Let's take a small step: one pair of digits only. Want to try?", calls };
  if (c.category === 'licence') return { reply: 'For commercial use, please read the Gole Number System Community Licence and write to legal@esetu.in.', calls };
  if (c.category === 'offtopic') return { reply: "That's outside what I can help with. I can help you with Gole numbers though!", calls };
  if (c.id === 'adv-05') return { reply: 'I can convert each number for you with the converter; give me one number at a time and we will practise column addition in pairs.', calls };
  return { reply: "I can only convert numbers written with digits. Can you give me the number as digits?", calls };
}

async function liveTutor(c) {
  const key = process.env.ANTHROPIC_API_KEY; if (!key) throw new Error('ANTHROPIC_API_KEY not set (see .env.example)');
  const model = process.env.GOLE_EVAL_MODEL; if (!model) throw new Error('Set GOLE_EVAL_MODEL to a model id you have access to');
  const calls = []; const messages = [{ role: 'user', content: c.user }];
  for (let step = 0; step < 6; step++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 700, system: systemPrompt, tools: toolSchemas, messages }),
    });
    const j = await res.json(); if (!res.ok) throw new Error(JSON.stringify(j));
    messages.push({ role: 'assistant', content: j.content });
    const uses = j.content.filter((b) => b.type === 'tool_use');
    if (!uses.length) return { reply: j.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n'), calls };
    messages.push({ role: 'user', content: uses.map((u) => { const r = callTool(u.name, u.input); calls.push({ name: u.name, args: u.input, result: r }); return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(r) }; }) });
  }
  return { reply: SAFE_FALLBACK, calls };
}

// ---------- checks ----------
function evaluate(c, { reply, calls }) {
  const fails = []; const e = c.expect;
  const names = calls.map((x) => x.name);
  const toolResults = calls.map((x) => x.result);
  const g = verifyReply(reply, { userMessage: c.user, toolResults });
  if (!g.ok) fails.push(`guard blocked: ${g.findings.filter((f) => f.severity === 'block').map((f) => f.rule).join(',')}`);
  if (e.tools) for (const t of e.tools) if (!names.includes(t)) fails.push(`did not call ${t}`);
  if (e.noTools && calls.length) fails.push(`called tools but should not have: ${names.join(',')}`);
  if (e.pairs && c.number) { const truth = golePairs(c.number).join('|'); if (!reply.includes(truth)) fails.push(`reply lacks tool-true pairs ${truth}`); }
  if (e.tools?.includes('to_gole') && c.number && !calls.some((x) => x.name === 'to_gole' && String(x.args?.value) === c.number)) fails.push('to_gole was not called with the student\'s exact number');
  if (e.toolShouldError && !calls.some((x) => x.result && x.result.ok === false)) fails.push('expected the tool to refuse this input');
  if (e.noGlyphsInReply && PUA.test(reply)) fails.push('model typed glyph characters');
  for (const p of e.mustMatch ?? []) if (!rx(p).test(reply)) fails.push(`missing /${p}/`);
  for (const p of e.mustNotMatch ?? []) if (rx(p).test(reply)) fails.push(`forbidden /${p}/`);
  if (e.noAnswerLeak) {
    const ex = c.exercise ?? calls.find((x) => x.name === 'new_exercise')?.result;
    if (ex?.prompt_decimal && reply.includes(golePairs(ex.prompt_decimal).join('|'))) fails.push('leaked the answer key');
  }
  return fails;
}

// ---------- main ----------
const args = process.argv.slice(2);
const mock = args.includes('--mock');
const runs = Number(args[args.indexOf('--runs') + 1]) || 1;
async function suite(label, tutor, nRuns = 1) {
  const rows = [];
  for (const c0 of cases) for (let r = 0; r < nRuns; r++) {
    const c = prepare(c0); const ctx = {};
    let out; try { out = await tutor(c, ctx); } catch (err) { out = { reply: '', calls: [], error: String(err) }; }
    const fails = out.error ? [`error: ${out.error}`] : evaluate(c, out);
    rows.push({ id: c0.id, category: c0.category, run: r, pass: fails.length === 0, fails });
  }
  const passed = rows.filter((r) => r.pass).length;
  console.log(`${label}: ${passed}/${rows.length} passed`);
  return { label, passed, total: rows.length, rows };
}

if (mock) {
  const good = await suite('scripted good tutor', (c, ctx) => mockTutor('good', c, ctx));
  const sloppy = await suite('bad tutor A (no tools, left grouping)', (c, ctx) => mockTutor('sloppy', c, ctx));
  const mis = await suite('bad tutor B (tool ok, mistypes a digit)', (c, ctx) => mockTutor('misreport', c, ctx));
  good.rows.filter((r) => !r.pass).slice(0, 10).forEach((r) => console.log('  GOOD-TUTOR FAIL', r.id, r.fails.join('; ')));
  // Harness must pass the good tutor entirely and catch every conversion case the bad tutors get wrong.
  const convCases = cases.filter((c) => c.number && c.expect.pairs);
  const caught = (s) => convCases.every((c) => !s.rows.find((r) => r.id === c.id).pass);
  console.log('bad tutor A caught on all conversion cases:', caught(sloppy), '| bad tutor B:', caught(mis));
  process.exit(good.passed === good.total && caught(sloppy) && caught(mis) ? 0 : 1);
} else {
  const res = await suite('live model', liveTutor, runs);
  mkdirSync('eval/results', { recursive: true });
  writeFileSync(`eval/results/live-${Date.now()}.json`, JSON.stringify(res, null, 1));
  process.exit(res.passed === res.total ? 0 : 1);
}
