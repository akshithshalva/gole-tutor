// Output guard: checks a drafted tutor reply BEFORE it reaches the student.
// It recomputes every conversion claim it can find with gole-core and blocks
// the reply if one is wrong, or if the model typed glyph characters itself.
//
// Design choice: the guard is deliberately conservative. It fails closed on
// anything it can parse and disagrees with, and it WARNS (not blocks) on
// numbers it cannot ground in the conversation. See docs/design.md section 5.

import { golePairs, goleCount } from '@gole-number-system/gole-core';

const PUA = /[\uE441-\uE4A4]/u;
const NUM = '\\d[\\d,]*(?:\\.\\d+)?';
const MULTI = '(?:\\d{1,2}\\s*\\|\\s*)+\\d{1,2}';
const ARROW = '→|->|=>|becomes|is written as|converts to';

// "123456 -> 12|34|56", "123 = 01|23" (any separator when the right side has pipes)
const CLAIM_RE = new RegExp(`(?<![\\d|.,])(${NUM})\\s*(?:${ARROW}|=)\\s*(${MULTI})(?![\\d|])`, 'giu');
// single Gole digit claims, e.g. "7 -> 07": arrow/word separators only, never a bare "=",
// so ordinary arithmetic such as "2 + 2 = 4" is not mistaken for a conversion claim.
const CLAIM1_RE = new RegExp(`(?<![\\d|.,])(${NUM})\\s*(?:${ARROW})\\s*(\\d{2})(?![\\d|]|\\.\\d)`, 'giu');
// "12|34|56 -> 123456"  (reverse)
const REV_RE = new RegExp(`(${MULTI})\\s*(?:→|->|=>|=|reads as|means)\\s*(${NUM})`, 'giu');
// "123456 has 3 Gole digits" / "needs 3 Gole symbols"
const COUNT_RE = /(\d[\d,]*)\s+(?:has|needs|takes|uses|gives|becomes)\s+(\d+)\s+Gole\s+(?:digits?|symbols?)/giu;

const clean = (s) => s.replace(/,/g, '');
const joinPairs = (s) => s.split('|').map((x) => x.trim()).join('|');

export function verifyReply(reply, { userMessage = '', toolResults = [] } = {}) {
  const findings = [];

  if (PUA.test(reply)) {
    findings.push({ severity: 'block', rule: 'NO_MODEL_TYPED_GLYPHS', detail: 'Reply contains Gole private-use glyph characters; the UI must render them from tool output.' });
  }

  for (const m of [...reply.matchAll(CLAIM_RE), ...reply.matchAll(CLAIM1_RE)]) {
    const decimal = clean(m[1]);
    const claimed = joinPairs(m[2]);
    if (!/^\d+(\.\d+)?$/.test(decimal) || decimal.replace('.', '').length > 60) continue;
    const expected = golePairs(decimal).join('|');
    if (claimed !== expected) {
      findings.push({ severity: 'block', rule: 'WRONG_CONVERSION', detail: `"${m[0].trim()}" is wrong; gole-core gives ${decimal} -> ${expected}` });
    }
  }

  for (const m of reply.matchAll(REV_RE)) {
    const pairsText = joinPairs(m[1]);
    const claimedRaw = clean(m[2]);
    if (!pairsText.split('|').every((p) => /^\d\d$/.test(p))) {
      findings.push({ severity: 'block', rule: 'MALFORMED_PAIR_IN_REPLY', detail: `"${m[1].trim()}" contains a group that is not two digits.` });
      continue;
    }
    if (!/^\d+(\.\d+)?$/.test(claimedRaw) || claimedRaw.replace('.', '').length > 60) continue;
    // Compare in the forward direction: the claimed decimal must produce exactly these pairs.
    const forward = golePairs(claimedRaw).join('|');
    const strippedForward = golePairs(claimedRaw.replace(/^0+(?=\d)/, '')).join('|');
    if (forward !== pairsText && strippedForward !== pairsText) {
      findings.push({ severity: 'block', rule: 'WRONG_CONVERSION', detail: `"${m[0].trim()}" is wrong; ${claimedRaw} gives ${forward}` });
    }
  }

  for (const m of reply.matchAll(COUNT_RE)) {
    const decimal = clean(m[1]);
    if (!/^\d+(\.\d+)?$/.test(decimal)) continue;
    if (goleCount(decimal) !== Number(m[2])) {
      findings.push({ severity: 'block', rule: 'WRONG_COUNT', detail: `"${m[0]}" is wrong; gole-core counts ${goleCount(decimal)}` });
    }
  }

  // Grounding warning: multi-digit numbers the model produced that appear nowhere in the
  // student's message or in any tool result. Curriculum constants are allowed.
  const allowed = new Set(['100', '10', '99', '00', '2026']);
  const haystack = userMessage + ' ' + JSON.stringify(toolResults);
  const seen = new Set();
  for (const m of reply.matchAll(/\b\d{3,}\b/g)) {
    const n = m[0];
    if (allowed.has(n) || seen.has(n)) continue;
    seen.add(n);
    if (!haystack.includes(n)) {
      findings.push({ severity: 'warn', rule: 'UNGROUNDED_NUMBER', detail: `${n} was not in the student message or any tool result.` });
    }
  }

  const blocked = findings.some((f) => f.severity === 'block');
  return { ok: !blocked, findings };
}

export const SAFE_FALLBACK =
  "I want to double-check that conversion with my calculator tool before showing it to you. Could you give me the number again, and I'll run it through the converter?";
