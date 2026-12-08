import { describe, expect, it } from 'vitest';
import {
  calcPosition,
  createItem,
  DISCOUNT_PRESETS,
  lei,
  nextOfferNumber,
  offerTotals,
  repriceOffer,
  updateItem,
} from '../src';
import { config, copyPrices, prices } from './helpers';

const raised = () => {
  const next = copyPrices();
  next.profiles.forEach((p) => (p.frame += lei(500)));
  return next;
};

describe('offerTotals', () => {
  it('takes every preset discount from the whole offer', () => {
    const items = [{ total: lei(6119) }, { total: lei(3937) }];
    for (const pct of DISCOUNT_PRESETS) {
      const totals = offerTotals(items, pct);
      expect(totals.subtotal).toBe(lei(10056));
      expect(totals.subtotal - totals.discount).toBe(totals.total);
      expect(totals.total % 100).toBe(0);
    }
    expect(offerTotals(items, 10).discount).toBe(lei(1006)); // 1005.6
    expect(offerTotals(items, 100).total).toBe(0);
    expect(offerTotals(items, 0).total).toBe(lei(10056));
  });

  it('is zero for an empty offer', () => {
    expect(offerTotals([], 20)).toEqual({ subtotal: 0, discount: 0, total: 0 });
  });
});

describe('editing a saved offer', () => {
  // The frozen price differs from what the formula gives now, as after a change of the formula.
  const saved = { ...createItem('a', config(), prices), unitPrice: lei(5000), total: lei(5000) };

  it('keeps the frozen price when only quantity, room or hinge change', () => {
    const next = updateItem(
      saved,
      { ...saved.config, qty: 3, room: 'Кухня', hinge: 'right' },
      prices,
    );
    expect(next.unitPrice).toBe(lei(5000));
    expect(next.total).toBe(lei(15000));
    expect(next.config.room).toBe('Кухня');
  });

  it('keeps the frozen price when extras come in a different order', () => {
    const extras = Object.fromEntries(
      Object.entries(saved.config.extras).reverse(),
    ) as typeof saved.config.extras;
    expect(updateItem(saved, { ...saved.config, extras }, prices).unitPrice).toBe(lei(5000));
  });

  it.each([
    ['type', { type: 'doubleTransom' }],
    ['width', { width: 1500 }],
    ['height', { height: 1600 }],
    ['opening', { sashes: ['turn', 'tiltTurn'] as const }],
    ['profile', { profileId: 'p82' }],
    ['glass', { glassId: 'g4' }],
    ['colour', { colorId: 'c2' }],
    ['extras', { extras: { ...config().extras, slopes: true } }],
    ['own rows', { works: ['w1'] }],
  ])('recalculates with the price list of the offer when %s changes', (_, patch) => {
    const changed = { ...saved.config, ...patch } as typeof saved.config;
    expect(updateItem(saved, changed, prices).unitPrice).toBe(
      calcPosition(changed, prices).unitPrice,
    );
  });
});

describe('repriceOffer', () => {
  const items = [createItem('a', config('double', { qty: 2 }), prices)];

  it('shows totals before and after and leaves the original items alone', () => {
    const frozen = structuredClone(items);
    const result = repriceOffer(items, 10, raised());
    if (!result.ok) throw new Error('expected ok');
    expect(result.before).toEqual(offerTotals(items, 10));
    // frame 5.4 m and impost 1.4 m, 500 lei more a metre, two pieces
    expect(result.after.subtotal - result.before.subtotal).toBe(lei(6.8 * 500 * 2));
    expect(items).toEqual(frozen);
  });

  it('lists positions that the new price list cannot price', () => {
    const next = copyPrices();
    next.profiles = next.profiles.filter((p) => p.id !== 'p70');
    expect(repriceOffer(items, 0, next)).toEqual({
      ok: false,
      missing: [{ itemId: 'a', field: 'profileId', id: 'p70' }],
    });
  });
});

describe('nextOfferNumber', () => {
  it('starts every year from 001', () => {
    expect(nextOfferNumber([], 2026)).toBe('2026-001');
    expect(nextOfferNumber(['2025-040', '2026-009'], 2026)).toBe('2026-010');
    expect(nextOfferNumber(['2026-010'], 2027)).toBe('2027-001');
  });

  it('goes past 999 and skips broken numbers', () => {
    expect(nextOfferNumber(['2026-999', '2026-x'], 2026)).toBe('2026-1000');
    expect(nextOfferNumber(['2026-1000', '2026-999'], 2026)).toBe('2026-1001');
  });
});
