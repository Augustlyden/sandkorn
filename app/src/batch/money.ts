export function toCents(price: string): number {
  return Math.round(parseFloat(price) * 100);
}

export function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function applyPercent(price: string, percent: number): string {
  const newCents = Math.round((toCents(price) * (100 + percent)) / 100);
  if (newCents < 0) {
    throw new Error(`Price would become negative: ${price} with ${percent}%`);
  }
  return fromCents(newCents);
}