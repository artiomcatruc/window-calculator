import { createItem, DEFAULT_PRICES, type Offer, offerTotals } from '@wc/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Module = typeof import('../src/state/draft');
let m: Module;

/** A fresh module with an empty storage, like a newly opened browser. */
beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  m = await import('../src/state/draft');
});

const draft = () => m.useDraft.getState();
const steps = () => {
  const { pastStates, futureStates } = m.useDraft.temporal.getState();
  return [pastStates.length, futureStates.length];
};
const typeWidth = (...values: number[]) =>
  values.forEach((width) => draft().patchConfig({ width }, 'width'));

const savedOffer = (): Offer => {
  const items = [createItem('a', draft().config, DEFAULT_PRICES)];
  return {
    id: 'o1',
    number: '2026-001',
    date: '2026-12-03',
    status: 'draft',
    lang: 'ro',
    clientId: 'c1',
    client: { name: 'Тест', phone: '', address: '' },
    itemsCount: 1,
    discountPct: 10,
    ...offerTotals(items, 10),
    deletedAt: null,
    items,
    prices: DEFAULT_PRICES,
  };
};

describe('back and forward', () => {
  it('starts with nothing to undo', () => {
    expect(steps()).toEqual([0, 0]);
    m.undo();
    m.redo();
    expect(draft().config.width).toBe(1300);
  });

  it('returns a change and repeats it', () => {
    draft().patchConfig({ glassId: 'g4' });
    m.undo();
    expect(draft().config.glassId).toBe('g2');
    m.redo();
    expect(draft().config.glassId).toBe('g4');
  });

  it('counts typing a number as one step', () => {
    typeWidth(1, 14, 140, 1400);
    expect(steps()).toEqual([1, 0]);
    m.undo();
    expect(draft().config.width).toBe(1300);
  });

  it('separates fields, and the same field after leaving it', () => {
    typeWidth(150, 1500);
    draft().patchConfig({ height: 1600 }, 'height');
    m.endGroup();
    draft().patchConfig({ height: 1700 }, 'height');
    expect(steps()).toEqual([3, 0]);
    m.undo();
    expect(draft().config).toMatchObject({ width: 1500, height: 1600 });
    m.undo();
    expect(draft().config).toMatchObject({ width: 1500, height: 1400 });
  });

  it('does not join clicks, however quick they are', () => {
    draft().patchConfig({ profileId: 'p82' });
    draft().patchConfig({ glassId: 'g3' });
    draft().patchConfig({ colorId: 'c2' });
    expect(steps()).toEqual([3, 0]);
  });

  it('makes a new step when typing continues after an undo', () => {
    typeWidth(150, 1500);
    m.undo();
    typeWidth(160, 1600);
    expect(steps()).toEqual([1, 0]);
    m.undo();
    expect(draft().config.width).toBe(1300);
  });

  it('remembers exactly 10 steps in both directions', () => {
    for (let i = 1; i <= 15; i++) draft().patchConfig({ qty: i + 1 });
    expect(steps()).toEqual([10, 0]);
    for (let i = 0; i < 20; i++) m.undo();
    expect(draft().config.qty).toBe(6);
    expect(steps()).toEqual([0, 10]);
    for (let i = 0; i < 20; i++) m.redo();
    expect(draft().config.qty).toBe(16);
  });

  it('forgets the way forward after a new change', () => {
    draft().patchConfig({ glassId: 'g4' });
    m.undo();
    draft().patchConfig({ colorId: 'c1' });
    expect(steps()).toEqual([1, 0]);
  });

  it('makes no step when nothing changed', () => {
    draft().patchConfig({ glassId: 'g2' });
    draft().setType('double');
    draft().patch({ discountPct: 0, lang: 'ru' });
    draft().cancelEdit();
    draft().removeItem('nothing');
    expect(steps()[0]).toBeLessThanOrEqual(1);
    draft().editItem('nothing');
    draft().duplicateItem('nothing');
    expect(steps()[0]).toBeLessThanOrEqual(1);
  });

  it('returns a removed position, the discount, the language and the client', () => {
    draft().addItem();
    const [item] = draft().items;
    draft().patch({ discountPct: 30 });
    draft().patch({ lang: 'ro', clientId: 'c1' });
    draft().removeItem(item!.id);
    m.undo();
    expect(draft().items).toEqual([item]);
    m.undo();
    expect(draft()).toMatchObject({ lang: 'ru', clientId: '' });
    m.undo();
    expect(draft().discountPct).toBe(0);
  });

  it('returns a draft cleared by mistake', () => {
    draft().addItem();
    draft().patch({ discountPct: 30 });
    draft().clear();
    expect(draft().items).toEqual([]);
    m.undo();
    expect(draft()).toMatchObject({ discountPct: 30 });
    expect(draft().items).toHaveLength(1);
  });
});

describe('positions', () => {
  it('changes the position that was opened, even if another one is removed meanwhile', () => {
    draft().addItem();
    draft().patchConfig({ width: 1500 });
    draft().addItem();
    const [first, second] = draft().items;
    draft().editItem(second!.id);
    draft().removeItem(first!.id);
    draft().patchConfig({ width: 1800 });
    draft().saveItem();
    expect(draft().items.map((item) => [item.id, item.config.width])).toEqual([[second!.id, 1800]]);
    expect(draft().editingItemId).toBeNull();
  });

  it('stops editing a position that is removed', () => {
    draft().addItem();
    const [item] = draft().items;
    draft().editItem(item!.id);
    draft().removeItem(item!.id);
    expect(draft().editingItemId).toBeNull();
  });

  it('puts a copy right after the original', () => {
    draft().addItem();
    draft().patchConfig({ width: 1500 });
    draft().addItem();
    draft().duplicateItem(draft().items[0]!.id);
    expect(draft().items.map((item) => item.config.width)).toEqual([1300, 1300, 1500]);
    expect(new Set(draft().items.map((item) => item.id)).size).toBe(3);
  });
});

describe('saved offers', () => {
  it('opens an offer for editing and gives the previous draft back', () => {
    draft().addItem();
    const before = draft().items;
    draft().loadOffer(savedOffer());
    expect(draft()).toMatchObject({ lang: 'ro', clientId: 'c1', discountPct: 10, reprice: false });
    expect(draft().items.map((item) => item.id)).toEqual(['a']);
    m.undo();
    expect(draft().offer).toBeNull();
    expect(draft().items).toEqual(before);
  });

  it('cannot bring back an offer after it was saved to the database', () => {
    draft().addItem();
    m.finishDraft();
    expect(draft().items).toEqual([]);
    expect(steps()).toEqual([0, 0]);
    m.undo();
    expect(draft().items).toEqual([]);
  });
});

describe('reloading the page', () => {
  it('keeps the draft and the history', async () => {
    draft().patchConfig({ glassId: 'g4' });
    draft().addItem();
    draft().patch({ discountPct: 20 });
    m.undo();
    vi.resetModules();
    m = await import('../src/state/draft');
    expect(draft().items).toHaveLength(1);
    expect(draft().config.glassId).toBe('g4');
    expect(steps()).toEqual([2, 1]);
    m.redo();
    expect(draft().discountPct).toBe(20);
    m.undo();
    m.undo();
    m.undo();
    expect(draft().items).toEqual([]);
    expect(draft().config.glassId).toBe('g2');
  });
});
