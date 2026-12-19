// Deterministic tool layer for the Gole tutor.
//
// Rule of this file: every decimal <-> Gole conversion is delegated to the
// official package @gole-number-system/gole-core. Code here only (a) validates
// input so the package never sees junk (it echoes unknown input back, see
// docs/design.md section 6), (b) packages results for the model/UI, and
// (c) compares student answers. There is no mapping table in this repo.

import {
  toGole,
  toGolePUA,
  fromGole,
  fromGolePUA,
  golePairs,
  goleCount,
  goleLabel,
} from '@gole-number-system/gole-core';

export const MAX_DIGITS = 60; // our own cap, not a package limit (assumption A6)
const PUA_FIRST = 0xe441; // symbol for 00, per gole_number_system_fonts docs
const PUA_LAST = 0xe4a4; // symbol for 99

const err = (code, message) => ({ ok: false, error: { code, message } });

/** Accept plain non-negative integers or simple decimals typed as text. */
export function normaliseDecimalInput(raw) {
  if (typeof raw !== 'string') raw = String(raw ?? '');
  const s = raw.trim().replace(/[\u2009\u00a0 ]/g, '');
  if (s === '') return err('EMPTY', 'No number was given.');
  if (!/^\d+(\.\d+)?$/.test(s)) {
    return err(
      'UNSUPPORTED_FORMAT',
      'Only plain non-negative numbers like 123 or 12.5 are supported in the tutor (no signs, separators, exponents or letters).'
    );
  }
  const digits = s.replace('.', '').length;
  if (digits > MAX_DIGITS) return err('TOO_LONG', `At most ${MAX_DIGITS} digits are supported.`);
  return { ok: true, value: s };
}

/** Decimal text -> Gole, using gole-core for every step. */
export function toGoleTool({ value }) {
  const n = normaliseDecimalInput(value);
  if (!n.ok) return n;
  const v = n.value;
  const text = toGole(v); // padded digits, ligature build
  const pua = toGolePUA(v);
  const pairs = golePairs(v);
  const count = goleCount(v);
  const label = goleLabel(v);

  // Self-check (defence in depth): the PUA text must read back to the same digits.
  const readBack = fromGolePUA(pua);
  const joined = v.includes('.') ? null : pairs.join('');
  if (joined !== null && readBack !== joined) {
    return err('SELF_CHECK_FAILED', 'Round-trip through the PUA build did not match; refusing to teach this value.');
  }
  return {
    ok: true,
    input: v,
    gole_text: text, // what the Gole font turns into symbols
    pairs, // e.g. ["12","34","56"]
    pairs_display: pairs.join('|'),
    gole_digit_count: count,
    screen_reader_label: label,
    pua_text: pua, // for the UI renderer only; the model must never type this
    padding_added: text.replace('.', '').length - v.replace('.', '').length,
  };
}

const PAIR_SEP = /[\s|,\[\]\-_/]+/;

/** Parse student/model input like "12|34|56", "[12][34]" or PUA glyphs into 2-digit pairs. */
export function parsePairsInput(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return err('EMPTY', 'No Gole digits were given.');
  // PUA glyph string -> digits via the official reader
  const cps = [...raw].map((c) => c.codePointAt(0));
  if (cps.every((c) => c >= PUA_FIRST && c <= PUA_LAST)) {
    const digits = fromGolePUA(raw);
    return { ok: true, pairs: digits.match(/\d\d/g) ?? [] };
  }
  const groups = raw.trim().split(PAIR_SEP).filter(Boolean);
  if (groups.length === 0) return err('EMPTY', 'No Gole digits were given.');
  const bad = groups.filter((g) => !/^\d\d$/.test(g));
  if (bad.length) {
    return err(
      'MALFORMED_PAIR',
      `Each Gole digit is exactly two decimal digits (00-99). Not valid: ${bad.join(', ')}`
    );
  }
  if (groups.length > MAX_DIGITS / 2) return err('TOO_LONG', 'Too many Gole digits.');
  return { ok: true, pairs: groups };
}

/** Gole pairs -> decimal text. */
export function fromGoleTool({ pairs }) {
  const p = parsePairsInput(pairs);
  if (!p.ok) return p;
  const digits = p.pairs.join('');
  const decimal = digits.replace(/^0+(?=\d)/, ''); // dropping leading zeros is formatting, not mapping
  // Cross-check with the official reader where a double is exact (<= 15 digits).
  if (digits.length <= 15) {
    const official = fromGole(digits);
    if (official !== Number(decimal)) {
      return err('SELF_CHECK_FAILED', 'Official fromGole() disagreed with the local reading; refusing to teach this value.');
    }
  }
  // Re-derive the pairs from the decimal result with the official package.
  const back = golePairs(decimal);
  const canon = back.join('|');
  const given = p.pairs.join('|');
  return {
    ok: true,
    pairs: p.pairs,
    pairs_display: given,
    decimal,
    gole_digit_count: p.pairs.length,
    leading_pair_is_zero_padded: /^0\d$/.test(p.pairs[0]) && p.pairs.length > 0,
    canonical_pairs_for_decimal: canon,
    // If the learner wrote extra leading 00 pairs, the value is the same but the writing is not canonical.
    is_canonical: canon === given,
  };
}

export function goleLabelTool({ value }) {
  const n = normaliseDecimalInput(value);
  if (!n.ok) return n;
  return { ok: true, input: n.value, screen_reader_label: goleLabel(n.value) };
}

/**
 * Split one Gole digit into its two parts.
 * Source: eSetu's public usecases README says "Each symbol = main shape (tens digit)
 * + modifier stroke (units digit)". The package docs do not spell this out
 * (assumption A3), so the tutor says "according to eSetu's published explanation".
 */
export function explainSymbolTool({ pair }) {
  if (typeof pair !== 'string' || !/^\d\d$/.test(pair)) {
    return err('MALFORMED_PAIR', 'A Gole digit is exactly two decimal digits, 00 to 99.');
  }
  return {
    ok: true,
    pair,
    main_symbol_index: Number(pair[0]),
    modifier_index: Number(pair[1]),
    note: 'Main = tens digit, modifier = units digit (eSetu usecases README). The glyph itself is drawn by the UI from the GoleStandard font.',
  };
}

// ---------- exercises: answers stay on the server ----------

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LEVELS = {
  1: { digits: [1, 2], note: 'one Gole digit' },
  2: { digits: [3, 4], note: 'odd length needs a left zero' },
  3: { digits: [5, 8], note: 'several pairs, odd and even' },
  4: { digits: [9, 14], note: 'long numbers, zeros inside' },
};

const sessions = new Map();

export function newExerciseTool({ level = 1, direction = 'to_gole', seed = Date.now() % 1e9 }) {
  const L = LEVELS[level];
  if (!L) return err('BAD_LEVEL', 'Level must be 1 to 4.');
  if (!['to_gole', 'from_gole'].includes(direction)) return err('BAD_DIRECTION', 'direction must be to_gole or from_gole');
  const rnd = mulberry32(seed);
  const len = L.digits[0] + Math.floor(rnd() * (L.digits[1] - L.digits[0] + 1));
  let s = String(1 + Math.floor(rnd() * 9));
  while (s.length < len) s += String(Math.floor(rnd() * 10));
  const id = `ex_${seed}_${level}_${direction}`;
  const answer = toGoleTool({ value: s });
  sessions.set(id, { level, direction, decimal: s, pairs: answer.pairs });
  const shown = direction === 'to_gole' ? { prompt_decimal: s } : { prompt_pairs: answer.pairs_display, prompt_pua: answer.pua_text };
  return { ok: true, exercise_id: id, level, direction, ...shown, answer_withheld: true };
}

const stripNoise = (s) => String(s ?? '').trim();

/** Deterministic grading and error diagnosis. The model only verbalises `diagnosis`. */
export function checkAnswerTool({ exercise_id, student_answer }) {
  const ex = sessions.get(exercise_id);
  if (!ex) return err('UNKNOWN_EXERCISE', 'No such exercise.');
  const ans = stripNoise(student_answer);
  if (ex.direction === 'to_gole') {
    const rawGroups = ans.split(PAIR_SEP).filter(Boolean);
    const parsed = parsePairsInput(ans);
    if (parsed.ok) {
      const exp = ex.pairs;
      const got = parsed.pairs;
      if (got.join('|') === exp.join('|')) return { ok: true, correct: true, diagnosis: 'correct', revealed: { pairs_display: exp.join('|') } };
      return { ok: true, correct: false, diagnosis: diagnosePairs(ex.decimal, got, exp), revealed: null };
    }
    // malformed: classic mistake is grouping from the left, leaving a single digit
    const joinedDigits = rawGroups.join('');
    if (joinedDigits === ex.decimal && ex.decimal.length % 2 === 1) {
      return { ok: true, correct: false, diagnosis: 'grouped_from_left_no_left_pad', revealed: null };
    }
    return { ok: true, correct: false, diagnosis: 'malformed_pair', revealed: null };
  }
  // from_gole: student gives decimal
  const n = normaliseDecimalInput(ans.replace(/,/g, ''));
  if (!n.ok) return { ok: true, correct: false, diagnosis: 'unparseable', revealed: null };
  const stripped = n.value.replace(/^0+(?=\d)/, '');
  if (stripped === ex.decimal) return { ok: true, correct: true, diagnosis: 'correct', revealed: { decimal: ex.decimal } };
  if (stripped.length === ex.decimal.length && [...stripped].filter((c, i) => c !== ex.decimal[i]).length === 1)
    return { ok: true, correct: false, diagnosis: 'one_digit_wrong', revealed: null };
  if (stripped.length !== ex.decimal.length) return { ok: true, correct: false, diagnosis: 'wrong_length', revealed: null };
  return { ok: true, correct: false, diagnosis: 'wrong_value', revealed: null };
}

function diagnosePairs(decimal, got, exp) {
  if (got.length !== exp.length) {
    if (got.length === exp.length - 1 && decimal.length % 2 === 1) return 'missing_left_zero_pad';
    return 'wrong_pair_count';
  }
  const diff = got.map((g, i) => (g === exp[i] ? 0 : 1)).reduce((a, b) => a + b, 0);
  if (diff === 0) return 'correct';
  if ([...got].sort().join() === [...exp].sort().join()) return 'pairs_in_wrong_order';
  if (decimal.length % 2 === 1 && got.join('|') === (decimal + '0').match(/\d\d/g).join('|')) return 'grouped_from_left_padded_right';
  if (diff === 1) return 'one_pair_wrong';
  return 'several_pairs_wrong';
}

/** Tool registry used by the orchestrator and by tests. */
export const TOOLS = {
  to_gole: toGoleTool,
  from_gole: fromGoleTool,
  gole_label: goleLabelTool,
  explain_symbol: explainSymbolTool,
  new_exercise: newExerciseTool,
  check_answer: checkAnswerTool,
};

export function callTool(name, args) {
  const fn = TOOLS[name];
  if (!fn) return err('UNKNOWN_TOOL', `No tool named ${name}`);
  try {
    return fn(args ?? {});
  } catch (e) {
    return err('TOOL_ERROR', String(e?.message ?? e));
  }
}
