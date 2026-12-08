import { type Bani, roundToLei } from './money';
import { calcPosition, type PriceField, type PriceLine, UnknownPriceItemError } from './pricing';
import type { PriceList, WindowConfig } from './schemas';
import { PARTS } from './window-types';

/** A position with its price frozen at the moment it was calculated. */
export interface OfferItem {
  id: string;
  config: WindowConfig;
  lines: PriceLine[];
  unitPrice: Bani;
  total: Bani;
}

export interface OfferTotals {
  subtotal: Bani;
  discount: Bani;
  total: Bani;
}

export function offerTotals(items: readonly { total: Bani }[], discountPct: number): OfferTotals {
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const discount = roundToLei((subtotal * discountPct) / 100);
  return { subtotal, discount, total: subtotal - discount };
}

export function createItem(id: string, config: WindowConfig, prices: PriceList): OfferItem {
  const { lines, unitPrice, total } = calcPosition(config, prices);
  return { id, config, lines, unitPrice, total };
}

/** Everything that affects the price of one piece: not the quantity, room or hinge side. */
const priceKey = (config: WindowConfig) =>
  JSON.stringify([
    config.type,
    config.width,
    config.height,
    config.sashes,
    config.profileId,
    config.glassId,
    config.colorId,
    Object.entries(config.extras).sort(([a], [b]) => a.localeCompare(b)),
    [...(config.works ?? [])].sort(),
    config.doorBottom ?? 'glass',
    config.threshold ?? 'standard',
    PARTS.map((part) => config[part] ?? null),
    config.design ?? null,
  ]);

/**
 * Edits a position of a saved offer. The frozen price stays unless something that affects
 * it has changed; then the position is priced with the price list saved in that offer.
 */
export function updateItem(
  item: OfferItem,
  config: WindowConfig,
  offerPrices: PriceList,
): OfferItem {
  if (priceKey(item.config) === priceKey(config)) {
    return { ...item, config, total: item.unitPrice * config.qty };
  }
  return createItem(item.id, config, offerPrices);
}

export interface ItemInput {
  id: string;
  config: WindowConfig;
}

/** Prices the chosen positions. The browser and the server use it, so their totals agree. */
export function priceInputs(
  inputs: readonly ItemInput[],
  prices: PriceList,
  saved: readonly OfferItem[] = [],
): OfferItem[] {
  const byId = new Map(saved.map((item) => [item.id, item]));
  return inputs.map(({ id, config }) => {
    const item = byId.get(id);
    return item ? updateItem(item, config, prices) : createItem(id, config, prices);
  });
}

/** Works without HTTPS too, unlike crypto.randomUUID. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export interface MissingPriceItem {
  itemId: string;
  field: PriceField;
  id: string;
}

export type RepriceResult =
  | { ok: true; items: OfferItem[]; before: OfferTotals; after: OfferTotals }
  | { ok: false; missing: MissingPriceItem[] };

/** "Recalculate with the current price list": gives both totals so they can be compared first. */
export function repriceOffer(
  items: readonly OfferItem[],
  discountPct: number,
  prices: PriceList,
): RepriceResult {
  const missing: MissingPriceItem[] = [];
  const repriced: OfferItem[] = [];
  for (const item of items) {
    try {
      repriced.push(createItem(item.id, item.config, prices));
    } catch (error) {
      if (!(error instanceof UnknownPriceItemError)) throw error;
      missing.push({ itemId: item.id, field: error.field, id: error.id });
    }
  }
  if (missing.length > 0) return { ok: false, missing };
  return {
    ok: true,
    items: repriced,
    before: offerTotals(items, discountPct),
    after: offerTotals(repriced, discountPct),
  };
}

/** Next number in the form 2026-001. Numbering restarts every year. */
export function nextOfferNumber(existing: readonly string[], year: number): string {
  const prefix = `${year}-`;
  const last = existing
    .filter((number) => number.startsWith(prefix))
    .map((number) => Number(number.slice(prefix.length)))
    .filter(Number.isInteger)
    .reduce((max, number) => Math.max(max, number), 0);
  return prefix + String(last + 1).padStart(3, '0');
}
