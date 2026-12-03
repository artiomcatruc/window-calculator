import {
  calcPosition,
  createItem,
  DEFAULT_PRICES,
  type ItemInput,
  type OfferItem,
  offerTotals,
  type PositionPrice,
  type PriceList,
  UnknownPriceItemError,
  updateItem,
  type WindowConfig,
  windowConfigSchema,
} from '@wc/core';
import { useMemo } from 'react';
import { usePrices } from '@/lib/queries';
import { type DraftData, useDraft } from './draft';

const FIELD_NAMES = { profileId: 'профиля', glassId: 'стеклопакета', colorId: 'цвета' };

const priceProblem = (error: unknown): string => {
  if (!(error instanceof UnknownPriceItemError)) throw error;
  return `Такого ${FIELD_NAMES[error.field]} нет в прайсе — выберите другой`;
};

export type ConfigPrice = { ok: true; price: PositionPrice } | { ok: false; problem: string };

export function priceConfig(config: WindowConfig, prices: PriceList): ConfigPrice {
  const parsed = windowConfigSchema.safeParse(config);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === 'width') return { ok: false, problem: 'Ширина должна быть от 300 до 6000 мм' };
    if (field === 'height') return { ok: false, problem: 'Высота должна быть от 300 до 3500 мм' };
    if (field === 'qty') return { ok: false, problem: 'Количество должно быть от 1 до 999' };
    return { ok: false, problem: parsed.error.issues[0]?.message ?? 'Проверьте параметры' };
  }
  try {
    return { ok: true, price: calcPosition(parsed.data, prices) };
  } catch (error) {
    return { ok: false, problem: priceProblem(error) };
  }
}

export interface DraftItem {
  input: ItemInput;
  item: OfferItem | null;
  problem: string | null;
}

/** The same rules the server applies when the offer is saved. */
export function priceDraft(
  {
    items,
    offer,
    reprice,
    discountPct,
  }: Pick<DraftData, 'items' | 'offer' | 'reprice' | 'discountPct'>,
  current: PriceList,
) {
  const prices = offer && !reprice ? offer.prices : current;
  const saved = new Map(offer && !reprice ? offer.items.map((item) => [item.id, item]) : []);
  const rows = items.map((input): DraftItem => {
    try {
      const frozen = saved.get(input.id);
      const item = frozen
        ? updateItem(frozen, input.config, prices)
        : createItem(input.id, input.config, prices);
      return { input, item, problem: null };
    } catch (error) {
      return { input, item: null, problem: priceProblem(error) };
    }
  });
  const priced = rows.flatMap((row) => (row.item ? [row.item] : []));
  return {
    prices,
    rows,
    items: priced,
    complete: priced.length === rows.length,
    totals: offerTotals(priced, discountPct),
  };
}

/** Price list the form works with: of the edited offer, or the current one. */
export function useActivePrices(): { current: PriceList; active: PriceList; ready: boolean } {
  const { data } = usePrices();
  const offer = useDraft((draft) => draft.offer);
  const reprice = useDraft((draft) => draft.reprice);
  const current = data?.prices ?? DEFAULT_PRICES;
  return { current, active: offer && !reprice ? offer.prices : current, ready: data !== undefined };
}

export function usePricedDraft() {
  const { current } = useActivePrices();
  const items = useDraft((draft) => draft.items);
  const offer = useDraft((draft) => draft.offer);
  const reprice = useDraft((draft) => draft.reprice);
  const discountPct = useDraft((draft) => draft.discountPct);
  return useMemo(
    () => priceDraft({ items, offer, reprice, discountPct }, current),
    [items, offer, reprice, discountPct, current],
  );
}
