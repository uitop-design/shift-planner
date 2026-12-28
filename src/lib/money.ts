const exact = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const whole = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

export function formatCents(cents: number): string {
  return exact.format(cents / 100);
}

/** Rounded to whole euros, for totals and chart labels. */
export function formatEuros(cents: number): string {
  return whole.format(cents / 100);
}

/** "14", "14.5" or "14,50" to cents without going through floats. Null when unreadable. */
export function parseCents(text: string): number | null {
  const match = /^(\d{1,5})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

/** Labour cost of one shift. Rounded per shift, so totals are plain sums of what is shown. */
export function shiftCost(paidMinutes: number, rateCents: number): number {
  return Math.round((paidMinutes * rateCents) / 60);
}
