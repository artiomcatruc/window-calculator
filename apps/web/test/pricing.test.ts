import { createConfig, createItem, DEFAULT_PRICES, type Offer, offerTotals } from '@wc/core';
import { describe, expect, it } from 'vitest';
import { offerDocument, pdfFileName } from '../src/lib/pdf-document';
import { priceConfig, priceDraft } from '../src/state/use-pricing';

const config = createConfig('double', DEFAULT_PRICES);
const raised = structuredClone(DEFAULT_PRICES);
raised.profiles.forEach((profile) => (profile.pricePerM2 += 50_000));

const item = { ...createItem('a', config, DEFAULT_PRICES), unitPrice: 500_000, total: 500_000 };
const offer: Offer = {
  id: 'o1',
  number: '2026-001',
  date: '2026-12-03',
  status: 'draft',
  lang: 'ru',
  clientId: 'c1',
  client: { name: 'Тест', phone: '', address: '' },
  itemsCount: 1,
  discountPct: 20,
  ...offerTotals([item], 20),
  deletedAt: null,
  items: [item],
  prices: DEFAULT_PRICES,
};
const inputs = [{ id: 'a', config }];

describe('priceConfig', () => {
  it.each([
    [{ width: 0 }, /Ширина/],
    [{ width: 14 }, /Ширина/],
    [{ height: 9000 }, /Высота/],
    [{ qty: 0 }, /Количество/],
    [{ profileId: 'x' }, /профиля/],
  ])('explains %j', (patch, text) => {
    const result = priceConfig({ ...config, ...patch }, DEFAULT_PRICES);
    expect(result.ok ? '' : result.problem).toMatch(text);
  });
});

describe('priceDraft', () => {
  it('uses the current price list for a new offer', () => {
    const { totals } = priceDraft(
      { items: inputs, offer: null, reprice: false, discountPct: 0 },
      raised,
    );
    expect(totals.total).toBe(createItem('a', config, raised).total);
  });

  it('keeps frozen prices of a saved offer until a recalculation is asked for', () => {
    const base = { items: inputs, offer, discountPct: 0 };
    expect(priceDraft({ ...base, reprice: false }, raised).totals.total).toBe(500_000);
    expect(priceDraft({ ...base, reprice: true }, raised).totals.total).toBe(
      createItem('a', config, raised).total,
    );
  });

  it('marks a position that cannot be priced and keeps the rest', () => {
    const bad = { id: 'b', config: { ...config, glassId: 'x' } };
    const result = priceDraft(
      { items: [...inputs, bad], offer: null, reprice: false, discountPct: 0 },
      DEFAULT_PRICES,
    );
    expect(result.complete).toBe(false);
    expect(result.rows[1]).toMatchObject({ item: null, problem: expect.stringMatching(/стекл/) });
    expect(result.items).toHaveLength(1);
  });
});

describe('PDF', () => {
  const text = (lang: 'ru' | 'ro', source = offer) =>
    JSON.stringify(offerDocument(source, lang)).replaceAll(' ', ' ');

  it('shows the frozen prices and the discount in the language of the offer', () => {
    expect(text('ru')).toMatch(/Коммерческое предложение № 2026-001.*5 000 лей.*Скидка 20%/s);
    expect(text('ro')).toMatch(/Ofertă comercială nr. 2026-001.*5 000 lei.*Reducere 20%/s);
  });

  it('has no discount line without a discount', () => {
    expect(text('ru', { ...offer, discountPct: 0 })).not.toContain('Скидка');
  });

  it('is named after the offer', () => {
    expect(pdfFileName(offer)).toBe('Оферта 2026-001.pdf');
    expect(pdfFileName(offer, 'ro')).toBe('Oferta 2026-001.pdf');
  });
});
