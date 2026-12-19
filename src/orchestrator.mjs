// Guarded reply loop: draft -> verify -> (one retry with feedback) -> safe fallback.
// `draft(feedback)` is any async function returning { reply, toolResults } (a real LLM call in production).
import { verifyReply, SAFE_FALLBACK } from './guard.mjs';

export async function guardedReply(draft, { userMessage }) {
  let feedback = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { reply, toolResults } = await draft(feedback);
    const v = verifyReply(reply, { userMessage, toolResults });
    if (v.ok) return { reply, attempts: attempt + 1, fellBack: false, findings: v.findings };
    feedback = 'Your draft was blocked: ' + v.findings.filter((f) => f.severity === 'block').map((f) => f.detail).join(' | ') +
      ' Call the tools again and copy their output exactly.';
  }
  return { reply: SAFE_FALLBACK, attempts: 2, fellBack: true, findings: [] };
}
