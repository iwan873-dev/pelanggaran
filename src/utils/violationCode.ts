export function extractViolationCodeNumber(code: string): number | null {
  const match = code.trim().match(/(\d+)$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
}

export function getNextViolationCode(existing: Array<{ code: string }>): string {
  const used = new Set(existing.map((v) => v.code.trim().toUpperCase()).filter(Boolean));
  let maxNum = 0;
  for (const item of existing) {
    const n = extractViolationCodeNumber(item.code);
    if (n !== null && n > maxNum) {
      maxNum = n;
    }
  }
  let candidateNum = maxNum + 1;
  let candidate = `P-${String(candidateNum).padStart(2, '0')}`;
  while (used.has(candidate)) {
    candidateNum += 1;
    candidate = `P-${String(candidateNum).padStart(2, '0')}`;
  }
  return candidate;
}

export function compareViolationCodes(a: { code: string }, b: { code: string }): number {
  const numA = extractViolationCodeNumber(a.code);
  const numB = extractViolationCodeNumber(b.code);
  if (numA !== null && numB !== null && numA !== numB) {
    return numA - numB;
  }
  return a.code.localeCompare(b.code);
}
