import { DICTIONARIES } from './i18n';
import type { LocalizedText } from './lang';
import { type Bani, roundToLei } from './money';
import {
  type BuiltinRow,
  type Color,
  EXTRAS,
  type Extra,
  type Glass,
  HARDWARE,
  type Hardware,
  type PriceList,
  type Profile,
  type WindowConfig,
  type WorkUnit,
} from './schemas';
import { areaMm2, layoutOf, type Rect, thresholdWidth, WINDOW_TYPES } from './window-types';

/** Parts of the window itself, priced per running metre, and glass and sandwich per m². */
export type WindowPart =
  | 'frame'
  | 'impost'
  | 'sash'
  | 'doorFrame'
  | 'doorSash'
  | 'threshold'
  | 'bead'
  | 'glass'
  | 'sandwich';

/**
 * `work` is an own row of the price list; its line carries the row's name.
 * `base` is in offers saved when the window was priced per m² as a whole.
 */
export type PriceLineKey = 'base' | WindowPart | 'fittings' | 'color' | Extra | 'work';
export type PriceUnit = 'm2' | 'm' | 'pcs' | 'percent';

export interface PriceLine {
  key: PriceLineKey;
  /** Only for an own row: built-in lines are named by their key. */
  name?: LocalizedText;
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

/** Own rows chosen for the position, in the order of the price list. Switched off ones count too. */
export const chosenWorks = (config: WindowConfig, prices: PriceList) =>
  (prices.works ?? []).filter((work) => config.works?.includes(work.id));

const DEFAULT_UNITS: Record<BuiltinRow, WorkUnit> = {
  turn: 'pcs',
  tiltTurn: 'pcs',
  door: 'pcs',
  mount: 'm2',
  demount: 'pcs',
  sill: 'm',
  drain: 'm',
  slopes: 'm',
  net: 'm2',
};

const isHardware = (key: BuiltinRow): key is Hardware =>
  (HARDWARE as readonly string[]).includes(key);

/** A built-in row as the price list has it, or the usual one. */
export function builtinRow(prices: PriceList, key: BuiltinRow) {
  const name = (lang: 'ru' | 'ro') =>
    isHardware(key) ? DICTIONARIES[lang].hardware[key] : DICTIONARIES[lang].extras[key];
  return (
    prices.rows?.[key] ?? {
      name: { ru: name('ru'), ro: name('ro') },
      unit: DEFAULT_UNITS[key],
      active: true,
    }
  );
}

const SILL_OVERHANG_MM = 100;

/** A door has no sill, neither has a product drawn in the constructor that is all doors. */
export const hasSill = (config: WindowConfig) =>
  (WINDOW_TYPES[config.type].sillWidth?.(config) ?? 0) > 0;

/** Sills and drips are cut 100 mm longer than the width under the window. */
export const sillLength = (config: WindowConfig) =>
  (WINDOW_TYPES[config.type].sillWidth?.(config) ?? 0) + SILL_OVERHANG_MM;

/** Slopes go up both sides and across the top. */
export const slopesLength = (config: WindowConfig) => 2 * config.height + config.width;

/** Extras that were chosen and make sense for this product (a door has no sill). */
export const activeExtras = (config: WindowConfig) =>
  EXTRAS.filter((extra) => {
    if (!config.extras[extra]) return false;
    if (extra === 'sill' || extra === 'drain') return hasSill(config);
    if (extra === 'net') return layoutOf(config).panels.some((p) => p.opening !== 'fixed');
    return true;
  });

const MM2_IN_M2 = 1_000_000;
const MM_IN_M = 1000;

/** Order of the extras among the lines of a position. */
const LINE_ORDER: readonly Extra[] = ['sill', 'drain', 'slopes', 'net', 'mount', 'demount'];

/** What a row is multiplied by: a length in mm, an area in mm² or a number of pieces. */
interface Measure {
  mm: number;
  mm2: number;
  pcs: number;
}

interface Row {
  key: PriceLineKey;
  unit: WorkUnit;
  /** Bani per unit, or hundredths of a percent. */
  price: Bani;
  measure: Measure;
  name?: LocalizedText;
}

/** A glass unit smaller than this is charged as this, in mm². */
const MIN_GLASS_MM2 = 300_000;

const perimeter = (rect: Rect) => Math.round(2 * (rect.width + rect.height));

/**
 * The window itself by the sizes of the product, without the thickness of the profile: frames
 * by their perimeter, imposts by their length, opening sashes by their perimeter, glazing beads
 * by the perimeter of each glass and sandwich panel, in mm; glass by the area of each unit, at
 * least 0.3 m², and sandwich panels by their area, in mm². A door frame has a threshold under its
 * leaves instead of the frame. Bars between the fills of a sash are priced as imposts, in a door
 * leaf as the door frame.
 */
function measureWindow(config: WindowConfig): Record<WindowPart, number> {
  const { frames, panels } = layoutOf(config);
  const parts: Record<WindowPart, number> = {
    frame: 0,
    impost: 0,
    sash: 0,
    doorFrame: 0,
    doorSash: 0,
    threshold: 0,
    bead: 0,
    glass: 0,
    sandwich: 0,
  };
  for (const frame of frames) {
    const inside = panels.filter((p) => p.x >= frame.x && p.x < frame.x + frame.width);
    // Every inner edge is shared by two panels, the outer edges are the frame itself.
    const imposts = (inside.reduce((sum, p) => sum + perimeter(p), 0) - perimeter(frame)) / 2;
    // Imposts are priced as their frame; a door frame has its own price.
    if (inside.some((p) => p.door)) {
      const threshold = thresholdWidth(frame, inside);
      parts.doorFrame += perimeter(frame) + imposts - threshold;
      parts.threshold += threshold;
    } else {
      parts.frame += perimeter(frame);
      parts.impost += imposts;
    }
  }
  for (const panel of panels) {
    if (panel.opening !== 'fixed') parts[panel.door ? 'doorSash' : 'sash'] += perimeter(panel);
    const bars = (panel.fills.reduce((sum, f) => sum + perimeter(f), 0) - perimeter(panel)) / 2;
    parts[panel.door ? 'doorFrame' : 'impost'] += bars;
    for (const fill of panel.fills) {
      parts.bead += perimeter(fill);
      const area = Math.round(fill.width * fill.height);
      if (fill.kind === 'sandwich') parts.sandwich += area;
      else parts.glass += Math.max(area, MIN_GLASS_MM2);
    }
  }
  return parts;
}

export function calcPosition(config: WindowConfig, prices: PriceList): PositionPrice {
  const items = findPriceItems(config, prices);
  const area = areaMm2(config);
  const areaM2 = area / MM2_IN_M2;
  const lines: PriceLine[] = [];

  const add = (
    key: PriceLineKey,
    qty: number,
    unit: PriceUnit,
    rate: Bani | null,
    raw = qty * (rate ?? 0),
    name?: LocalizedText,
  ) => {
    lines.push({ key, ...(name && { name }), qty, unit, rate, amount: roundToLei(raw) });
    return raw;
  };

  // Multiplied in mm and mm², then divided: whole numbers keep the rounding exact.
  const addMetres = (key: PriceLineKey, mm: number, rate: Bani, name?: LocalizedText) =>
    add(key, mm / MM_IN_M, 'm', rate, (mm * rate) / MM_IN_M, name);
  const addArea = (key: PriceLineKey, mm2: number, rate: Bani, name?: LocalizedText) =>
    add(key, mm2 / MM2_IN_M2, 'm2', rate, (mm2 * rate) / MM2_IN_M2, name);

  const { profile, glass } = items;
  const parts = measureWindow(config);
  const rates: Record<Exclude<WindowPart, 'glass' | 'sandwich'>, Bani> = {
    frame: profile.frame,
    impost: profile.frame,
    sash: profile.sash,
    doorFrame: profile.doorFrame,
    doorSash: profile.doorSash,
    threshold: config.threshold === 'aluminium' ? profile.aluminiumThreshold : profile.threshold,
    bead: profile.bead,
  };
  let windowRaw = 0;
  for (const [part, rate] of Object.entries(rates) as [keyof typeof rates, Bani][]) {
    if (parts[part] > 0) windowRaw += addMetres(part, parts[part], rate);
  }
  windowRaw += addArea('glass', parts.glass, glass.pricePerM2);
  if (parts.sandwich > 0) windowRaw += addArea('sandwich', parts.sandwich, profile.sandwich);

  const { panels } = layoutOf(config);
  const opens = panels.filter((p) => p.opening !== 'fixed');
  const measureOf = (parts: typeof panels): Measure => ({
    mm: parts.reduce((sum, p) => sum + Math.round(2 * (p.width + p.height)), 0),
    mm2: parts.reduce((sum, p) => sum + Math.round(p.width * p.height), 0),
    pcs: parts.length,
  });

  // Fittings: each kind of sash and the door part make one line, unless counted as a percent.
  let fittings = 0;
  const percentFittings: Row[] = [];
  for (const kind of HARDWARE) {
    const parts =
      kind === 'door' ? panels.filter((p) => p.door) : opens.filter((p) => p.opening === kind);
    const { unit, active } = builtinRow(prices, kind);
    if (!active || parts.length === 0) continue;
    const measure = measureOf(parts);
    const price = prices.hardware[kind];
    if (unit === 'percent') percentFittings.push({ key: 'fittings', unit, price, measure });
    if (unit === 'm') fittings += (measure.mm * price) / MM_IN_M;
    if (unit === 'm2') fittings += (measure.mm2 * price) / MM2_IN_M2;
    if (unit === 'pcs') fittings += measure.pcs * price;
  }
  if (fittings > 0) add('fittings', opens.length, 'pcs', null, fittings);

  const { percent } = items.color;
  if (percent > 0) add('color', percent, 'percent', null, ((windowRaw + fittings) * percent) / 100);

  // Works and extras. By default a row takes the outer contour, the area of the frames
  // and one piece per product; sill, drip, slopes and the net measure their own.
  const whole: Measure = { mm: 2 * (config.width + config.height), mm2: area, pcs: 1 };
  const sill = sillLength(config);
  const measures: Record<Extra, Measure> = {
    sill: { ...whole, mm: sill },
    drain: { ...whole, mm: sill },
    slopes: { ...whole, mm: slopesLength(config) },
    net: measureOf(opens),
    mount: whole,
    demount: whole,
  };

  const active = activeExtras(config);
  const rows: Row[] = [
    ...percentFittings,
    ...LINE_ORDER.filter((extra) => active.includes(extra)).map((extra) => ({
      key: extra,
      unit: builtinRow(prices, extra).unit,
      price: prices.extras[extra],
      measure: measures[extra],
      ...(prices.rows?.[extra] && { name: prices.rows[extra].name }),
    })),
    ...chosenWorks(config, prices).map(({ unit, price, name }) => ({
      key: 'work' as const,
      unit,
      price,
      measure: whole,
      name,
    })),
  ];
  for (const { key, unit, price, measure, name } of rows) {
    if (unit === 'm') addMetres(key, measure.mm, price, name);
    if (unit === 'm2') addArea(key, measure.mm2, price, name);
    if (unit === 'pcs') add(key, measure.pcs, 'pcs', price, undefined, name);
  }
  // A percent is taken from the whole position: every line above, not from each other.
  const position = lines.reduce((sum, line) => sum + line.amount, 0);
  for (const { key, unit, price, name } of rows) {
    if (unit === 'percent') {
      add(key, price / 100, 'percent', null, (position * price) / 10_000, name);
    }
  }

  const unitPrice = lines.reduce((sum, line) => sum + line.amount, 0);
  return { areaM2, lines, unitPrice, qty: config.qty, total: unitPrice * config.qty };
}
