import { type Bani, roundToLei } from './money';
import type { Color, Extra, Glass, PriceList, Profile, WindowConfig } from './schemas';
import { areaMm2, WINDOW_TYPES } from './window-types';

export type PriceLineKey = 'base' | 'fittings' | 'color' | Extra;
export type PriceUnit = 'm2' | 'm' | 'pcs' | 'percent';

export interface PriceLine {
  key: PriceLineKey;
  qty: number;
  unit: PriceUnit;
  /** Price of one unit, or null when the line mixes several prices. */
  rate: Bani | null;
  amount: Bani;
}

export interface PositionPrice {
  areaM2: number;
  lines: PriceLine[];
  unitPrice: Bani;
  qty: number;
  total: Bani;
}

export type PriceField = 'profileId' | 'glassId' | 'colorId';

/** The price list has no such profile, glass or colour. Never replaced with another one silently. */
export class UnknownPriceItemError extends Error {
  constructor(
    readonly field: PriceField,
    readonly id: string,
  ) {
    super(`Price list has no item "${id}" for ${field}`);
    this.name = 'UnknownPriceItemError';
  }
}

export interface PriceItems {
  profile: Profile;
  glass: Glass;
  color: Color;
}

function findItem<T extends { id: string }>(items: T[], field: PriceField, id: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new UnknownPriceItemError(field, id);
  return item;
}

/** Inactive items are found too: they are hidden in the form but still used by old positions. */
export const findPriceItems = (config: WindowConfig, prices: PriceList): PriceItems => ({
  profile: findItem(prices.profiles, 'profileId', config.profileId),
  glass: findItem(prices.glass, 'glassId', config.glassId),
  color: findItem(prices.colors, 'colorId', config.colorId),
});

const MM2_IN_M2 = 1_000_000;
const MM_IN_M = 1000;
/** Sills and drips are cut longer than the opening. */
const SILL_OVERHANG_MM = 100;

/**
 * Price of the window itself: area × (profile + glass per m²).
 *
 * This is the only place that knows the pricing method. If the real price list turns out
 * to be per running metre or a width × height table, only this function changes.
 */
function basePrice(area: number, { profile, glass }: PriceItems) {
  const rate = profile.pricePerM2 + glass.pricePerM2;
  return { qty: area / MM2_IN_M2, unit: 'm2' as const, rate, raw: (area * rate) / MM2_IN_M2 };
}

export function calcPosition(config: WindowConfig, prices: PriceList): PositionPrice {
  const type = WINDOW_TYPES[config.type];
  const items = findPriceItems(config, prices);
  const area = areaMm2(config.type, config.width, config.height);
  const areaM2 = area / MM2_IN_M2;
  const lines: PriceLine[] = [];

  const add = (
    key: PriceLineKey,
    qty: number,
    unit: PriceUnit,
    rate: Bani | null,
    raw = qty * (rate ?? 0),
  ) => lines.push({ key, qty, unit, rate, amount: roundToLei(raw) });

  // Multiplied in mm and mm², then divided: whole numbers keep the rounding exact.
  const addMetres = (key: PriceLineKey, mm: number, rate: Bani) =>
    add(key, mm / MM_IN_M, 'm', rate, (mm * rate) / MM_IN_M);
  const addArea = (key: PriceLineKey, rate: Bani) =>
    add(key, areaM2, 'm2', rate, (area * rate) / MM2_IN_M2);

  const base = basePrice(area, items);
  add('base', base.qty, base.unit, base.rate, base.raw);

  const opening = config.sashes.filter((sash) => sash !== 'fixed');
  const fittings =
    opening.reduce((sum, sash) => sum + prices.hardware[sash as 'turn' | 'tiltTurn'], 0) +
    (type.hasDoor ? prices.hardware.door : 0);
  if (fittings > 0) add('fittings', opening.length, 'pcs', null, fittings);

  const { percent } = items.color;
  if (percent > 0) add('color', percent, 'percent', null, ((base.raw + fittings) * percent) / 100);

  const { extras } = config;
  if (type.sillWidth) {
    const length = type.sillWidth(config.width) + SILL_OVERHANG_MM;
    if (extras.sill) addMetres('sill', length, prices.extras.sill);
    if (extras.drain) addMetres('drain', length, prices.extras.drain);
  }
  if (extras.slopes) {
    addMetres('slopes', 2 * config.height + config.width, prices.extras.slopes);
  }
  if (extras.net && opening.length > 0) add('net', opening.length, 'pcs', prices.extras.net);
  if (extras.mount) addArea('mount', prices.extras.mount);
  if (extras.demount) addArea('demount', prices.extras.demount);

  const unitPrice = lines.reduce((sum, line) => sum + line.amount, 0);
  return { areaM2, lines, unitPrice, qty: config.qty, total: unitPrice * config.qty };
}
