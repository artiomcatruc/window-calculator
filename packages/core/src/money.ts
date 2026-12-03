/** Amount in bani (1 leu = 100 bani), always an integer. */
export type Bani = number;

export const lei = (amount: number): Bani => Math.round(amount * 100);

/**
 * Offers show whole lei, so every price line is rounded to a whole leu before it is
 * added up. This keeps "price × quantity" equal to the printed total.
 */
export const roundToLei = (bani: number): Bani => Math.round(bani / 100) * 100;

const NBSP = ' ';

export function formatNumber(value: number, fractionDigits = 0): string {
  const [int = '0', fraction] = Math.abs(value).toFixed(fractionDigits).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+$)/g, NBSP);
  const sign = value < 0 && Number(value.toFixed(fractionDigits)) !== 0 ? '−' : '';
  return sign + grouped + (fraction ? `,${fraction}` : '');
}

/** "6 119" for whole lei, "6 119,50" when there are bani. */
export const formatBani = (bani: Bani): string =>
  formatNumber(bani / 100, bani % 100 === 0 ? 0 : 2);
