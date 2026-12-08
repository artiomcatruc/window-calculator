import { describe, expect, it } from 'vitest';
import {
  changeType,
  discountSchema,
  priceListSchema,
  WINDOW_TYPE_IDS,
  windowConfigSchema,
} from '../src';
import { config, copyPrices, NO_EXTRAS, prices } from './helpers';

const valid = (c: unknown) => windowConfigSchema.safeParse(c).success;

describe('windowConfigSchema', () => {
  it.each(WINDOW_TYPE_IDS)('accepts a new %s', (type) => {
    expect(windowConfigSchema.parse(config(type))).toEqual(config(type));
  });

  it.each([
    ['too narrow', { width: 299 }],
    ['too wide', { width: 6001 }],
    ['too high', { height: 3501 }],
    ['half a millimetre', { width: 1300.5 }],
    ['not a number', { width: Number.NaN }],
    ['zero quantity', { qty: 0 }],
    ['missing sash', { sashes: ['fixed'] }],
    ['extra sash', { sashes: ['fixed', 'turn', 'turn'] }],
    ['missing extras', { extras: { mount: true } }],
  ])('rejects %s', (_, patch) => {
    expect(valid({ ...config('double'), ...patch })).toBe(false);
  });

  it('does not allow a fixed door', () => {
    expect(valid({ ...config('balconyDoor'), sashes: ['fixed'] })).toBe(false);
    expect(valid({ ...config('balconyBlock'), sashes: ['fixed', 'fixed'] })).toBe(false);
    expect(valid({ ...config('balconyBlock'), sashes: ['turn', 'fixed'] })).toBe(true);
  });

  it('refuses a part entered by hand that does not fit', () => {
    const block = config('balconyBlock', { width: 2000 });
    expect(valid({ ...block, doorWidth: 1800 })).toBe(true);
    expect(windowConfigSchema.safeParse({ ...block, doorWidth: 1801 }).error?.issues).toEqual([
      expect.objectContaining({ path: ['doorWidth'], message: 'Ширина двери: от 200 до 1800 мм' }),
    ]);
  });
});

describe('changeType', () => {
  it('keeps the profile, glass, colour, extras, quantity and room', () => {
    const before = config('double', {
      profileId: 'p82',
      glassId: 'g3',
      colorId: 'c2',
      extras: { ...NO_EXTRAS, slopes: true },
      qty: 4,
      room: 'Зал',
    });
    const after = changeType(before, 'triple');
    expect(after).toEqual({
      ...before,
      type: 'triple',
      width: 2000,
      height: 1400,
      sashes: ['fixed', 'tiltTurn', 'fixed'],
    });
    expect(valid(after)).toBe(true);
  });

  it('does not reset the size when the same type is chosen again', () => {
    const c = config('double', { width: 1550 });
    expect(changeType(c, 'double')).toEqual(c);
  });
});

describe('priceListSchema', () => {
  it('accepts the default price list', () => {
    expect(priceListSchema.parse(prices)).toEqual(prices);
  });

  it('allows an empty Romanian name but not an empty Russian one', () => {
    const next = copyPrices();
    next.profiles[0]!.name.ro = '';
    expect(priceListSchema.safeParse(next).success).toBe(true);
    next.profiles[0]!.name.ru = ' ';
    expect(priceListSchema.safeParse(next).success).toBe(false);
  });

  it('rejects negative prices, duplicate ids and a list with nothing to choose', () => {
    const negative = copyPrices();
    negative.extras.mount = -1;
    const negativeGlass = copyPrices();
    negativeGlass.glass[0]!.pricePerM2 = -1;
    const duplicate = copyPrices();
    duplicate.colors[1]!.id = 'c0';
    const nothing = copyPrices();
    nothing.glass.forEach((g) => (g.active = false));
    for (const list of [negative, negativeGlass, duplicate, nothing]) {
      expect(priceListSchema.safeParse(list).success).toBe(false);
    }
  });
});

describe('discountSchema', () => {
  it.each([
    [0, true],
    [5, true],
    [100, true],
    [101, false],
    [-1, false],
    [12.5, false],
  ])('%d → %s', (value, ok) => {
    expect(discountSchema.safeParse(value).success).toBe(ok);
  });
});
