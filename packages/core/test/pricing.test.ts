import { describe, expect, it } from 'vitest';
import {
  areaMm2,
  calcPosition,
  lei,
  UnknownPriceItemError,
  WINDOW_TYPE_IDS,
  type WindowConfig,
} from '../src';
import { config, copyPrices, NO_EXTRAS, prices } from './helpers';

const line = (c: WindowConfig, key: string) =>
  calcPosition(c, prices).lines.find((l) => l.key === key);

describe('calcPosition', () => {
  it('counts a window by hand', () => {
    const result = calcPosition(config('double', { width: 1300, height: 1400 }), prices);
    expect(result.areaM2).toBeCloseTo(1.82);
    expect(result.lines.map((l) => [l.key, l.amount])).toEqual([
      ['base', lei(3185)], // 1.82 m² × 1750
      ['fittings', lei(950)], // one tilt-and-turn sash
      ['sill', lei(588)], // 1.4 m × 420
      ['drain', lei(252)], // 1.4 m × 180
      ['net', lei(364)], // one opening sash, 0.65 × 1.4 = 0.91 m² × 400
      ['mount', lei(764)], // 1.82 m² × 420 = 764.4
    ]);
    expect(result.unitPrice).toBe(lei(6103));
  });

  it('price × quantity always equals the total and lines always add up', () => {
    for (const type of WINDOW_TYPE_IDS) {
      for (let width = 600; width <= 2000; width += 10) {
        for (const qty of [1, 2, 3, 5]) {
          const r = calcPosition(config(type, { width, qty, colorId: 'c2' }), prices);
          expect(r.unitPrice * qty).toBe(r.total);
          expect(r.lines.reduce((sum, l) => sum + l.amount, 0)).toBe(r.unitPrice);
          expect(r.unitPrice % 100).toBe(0);
        }
      }
    }
  });

  it('adds the colour percent to the window and fittings only', () => {
    const c = config('double', { width: 1000, height: 1000, colorId: 'c1' });
    expect(line(c, 'color')?.amount).toBe(lei((1750 + 950) * 0.2));
  });

  it('does not charge sill and drip for a door', () => {
    const keys = calcPosition(config('balconyDoor'), prices).lines.map((l) => l.key);
    expect(keys).not.toContain('sill');
    expect(keys).not.toContain('drain');
  });

  it('charges sill in a balcony block only for the window part', () => {
    // 2000 mm wide, door 800, window 1200 + 100 overhang
    expect(line(config('balconyBlock'), 'sill')?.qty).toBe(1.3);
  });

  it('charges the net by the area of the opening sashes and none for a fixed window', () => {
    const two = config('double', { width: 1300, height: 1400, sashes: ['turn', 'tiltTurn'] });
    expect(line(two, 'net')).toMatchObject({ qty: 1.82, unit: 'm2', amount: lei(728) });
    expect(line(config('double', { sashes: ['fixed', 'fixed'] }), 'net')).toBeUndefined();
  });

  it('charges demounting once per piece, whatever the size', () => {
    const extras = { ...NO_EXTRAS, demount: true };
    expect(line(config('triple', { extras }), 'demount')).toMatchObject({
      qty: 1,
      unit: 'pcs',
      amount: lei(250),
    });
  });

  it('counts a built-in row the way the price list says', () => {
    const changed = copyPrices();
    changed.extras = { ...changed.extras, mount: lei(50), net: lei(300), demount: 5_00 };
    const row = (unit: 'm' | 'pcs' | 'percent') => ({
      name: { ru: 'Строка', ro: '' },
      unit,
      active: true,
    });
    changed.rows = { mount: row('m'), net: row('pcs'), demount: row('percent') };
    const extras = { ...NO_EXTRAS, mount: true, net: true, demount: true };
    const c = config('double', { width: 1000, height: 1000, sashes: ['turn', 'tiltTurn'], extras });
    const lines = calcPosition(c, changed).lines;
    expect(lines.find((l) => l.key === 'mount')).toMatchObject({ qty: 4, unit: 'm' }); // contour
    expect(lines.find((l) => l.key === 'net')).toMatchObject({ qty: 2, amount: lei(600) }); // sashes
    const rest = lines.filter((l) => l.key !== 'demount').reduce((sum, l) => sum + l.amount, 0);
    expect(rest).toBe(lei(4150));
    // 5% of the rest, 207.5 rounded to a whole leu
    expect(lines.at(-1)).toMatchObject({ key: 'demount', unit: 'percent', amount: lei(208) });
  });

  it('counts fittings by the chosen unit and not at all when switched off', () => {
    const changed = copyPrices();
    changed.hardware = { turn: lei(100), tiltTurn: lei(100), door: lei(100) };
    const name = { ru: 'Створка', ro: '' };
    changed.rows = { turn: { name, unit: 'm2', active: true } };
    const c = config('double', { width: 1000, height: 1000, sashes: ['turn', 'tiltTurn'] });
    const fittings = () => calcPosition(c, changed).lines.find((l) => l.key === 'fittings');
    expect(fittings()?.amount).toBe(lei(150)); // 0.5 m² × 100 + one piece × 100
    changed.rows.tiltTurn = { name, unit: 'pcs', active: false };
    expect(fittings()?.amount).toBe(lei(50));
  });

  it('counts own rows per metre of the contour, per m², per piece and as a percent', () => {
    const changed = copyPrices();
    changed.works = [
      { id: 'm', name: { ru: 'Пена', ro: '' }, unit: 'm', price: lei(10), active: true },
      { id: 'a', name: { ru: 'Плёнка', ro: '' }, unit: 'm2', price: lei(100), active: true },
      { id: 'p', name: { ru: 'Сборка', ro: '' }, unit: 'pcs', price: lei(150), active: false },
      { id: 'x', name: { ru: 'Работа', ro: '' }, unit: 'percent', price: 10_00, active: true },
      { id: 'n', name: { ru: 'Не выбрана', ro: '' }, unit: 'pcs', price: lei(999), active: true },
    ];
    const c = config('single', {
      width: 1000,
      height: 1000,
      sashes: ['fixed'],
      extras: NO_EXTRAS,
      works: ['x', 'p', 'a', 'm'],
    });
    const result = calcPosition(c, changed);
    expect(result.lines.map((l) => [l.key, l.name?.ru, l.amount])).toEqual([
      ['base', undefined, lei(1750)], // 1 m² × 1750
      ['work', 'Пена', lei(40)], // 4 m × 10
      ['work', 'Плёнка', lei(100)], // 1 m² × 100
      ['work', 'Сборка', lei(150)], // switched off, but chosen earlier
      ['work', 'Работа', lei(204)], // 10% of 2040
    ]);
  });

  it('leaves only the window itself when there are no extras and no opening sashes', () => {
    const c = config('single', { sashes: ['fixed'], extras: NO_EXTRAS });
    expect(calcPosition(c, prices).lines.map((l) => l.key)).toEqual(['base']);
  });

  it('refuses an unknown profile instead of taking another one', () => {
    const c = config('double', { profileId: 'gone' });
    expect(() => calcPosition(c, prices)).toThrow(UnknownPriceItemError);
    expect(() => calcPosition(c, prices)).toThrow(/profileId/);
  });

  it('still prices an item switched off in the price list', () => {
    const changed = copyPrices();
    changed.profiles.find((p) => p.id === 'p70')!.active = false;
    expect(calcPosition(config(), changed).unitPrice).toBe(
      calcPosition(config(), prices).unitPrice,
    );
  });
});

describe('areaMm2', () => {
  it('is width × height for a plain window', () => {
    expect(areaMm2('triple', 2000, 1400)).toBe(2_800_000);
  });

  it('counts the door and the window of a balcony block separately', () => {
    expect(areaMm2('balconyBlock', 2000, 2150)).toBe(800 * 2150 + 1200 * 1333);
  });
});
