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
      ['net', lei(380)], // one opening sash
      ['mount', lei(764)], // 1.82 m² × 420 = 764.4
    ]);
    expect(result.unitPrice).toBe(lei(6119));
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

  it('charges one net per opening sash and none for a fixed window', () => {
    const two = config('double', { sashes: ['turn', 'tiltTurn'] });
    expect(line(two, 'net')).toMatchObject({ qty: 2, amount: lei(760) });
    expect(line(config('double', { sashes: ['fixed', 'fixed'] }), 'net')).toBeUndefined();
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
