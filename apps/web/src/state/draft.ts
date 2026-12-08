import {
  createConfig,
  changeType,
  DEFAULT_PRICES,
  type ItemInput,
  type Lang,
  newId,
  type Offer,
  type PriceList,
  toCustom,
  type WindowConfig,
  type WindowTypeId,
} from '@wc/core';
import { temporal, type TemporalState } from 'zundo';
import { create, type StateCreator, useStore } from 'zustand';
import { persist } from 'zustand/middleware';

export const HISTORY_LIMIT = 10;

/** Everything the "back" and "forward" buttons return. */
export interface DraftData {
  /** The window in the form. While a size is being typed it may be out of range. */
  config: WindowConfig;
  /** Position of the offer that is being changed in the form. */
  editingItemId: string | null;
  items: ItemInput[];
  clientId: string;
  lang: Lang;
  discountPct: number;
  /** The saved offer that is being edited, with its frozen prices. */
  offer: Offer | null;
  /** Price the edited offer with the current price list. */
  reprice: boolean;
}

interface DraftActions {
  /** Changes with the same group in a row (typing in one field) make one step of history. */
  patchConfig: (patch: Partial<WindowConfig>, group?: string) => void;
  setType: (type: WindowTypeId) => void;
  /** The product in the form goes on in the constructor; a drawn one stays as it is. */
  openConstructor: () => void;
  /** Another product altogether, as a template of the constructor. */
  setConfig: (config: WindowConfig) => void;
  resetConfig: (prices: PriceList) => void;
  addItem: () => void;
  editItem: (id: string) => void;
  saveItem: () => void;
  cancelEdit: () => void;
  duplicateItem: (id: string) => void;
  removeItem: (id: string) => void;
  patch: (
    patch: Partial<Pick<DraftData, 'clientId' | 'lang' | 'discountPct' | 'reprice'>>,
    group?: string,
  ) => void;
  loadOffer: (offer: Offer) => void;
  clear: () => void;
}

export type Draft = DraftData & DraftActions;

const emptyOffer = {
  editingItemId: null,
  items: [],
  clientId: '',
  lang: 'ru',
  discountPct: 0,
  offer: null,
  reprice: false,
} satisfies Omit<DraftData, 'config'>;

/* Typing "1400" is one step: the state before the first digit is kept, the rest is skipped. */
let currentGroup: string | undefined;
let lastGroup: string | undefined;

export const endGroup = () => {
  lastGroup = undefined;
};

const creator: StateCreator<Draft> = (set, get) => {
  const change = (patch: Partial<DraftData>, group?: string) => {
    const state = get();
    const changed = Object.entries(patch).some(
      ([key, value]) => !Object.is(state[key as keyof DraftData], value),
    );
    if (!changed) return;
    currentGroup = group;
    set(patch);
    currentGroup = undefined;
  };

  return {
    config: createConfig('double', DEFAULT_PRICES),
    ...emptyOffer,

    patchConfig: (patch, group) => {
      const { config } = get();
      const changed = Object.entries(patch).some(
        ([key, value]) =>
          JSON.stringify(config[key as keyof WindowConfig]) !== JSON.stringify(value),
      );
      if (changed) change({ config: { ...config, ...patch } }, group);
    },
    setType: (type) => change({ config: changeType(get().config, type) }),
    openConstructor: () => change({ config: toCustom(get().config) }),
    setConfig: (config) => change({ config }),
    resetConfig: (prices) => change({ config: createConfig(get().config.type, prices) }),

    addItem: () => {
      const { items, config } = get();
      change({ items: [...items, { id: newId(), config }] });
    },
    editItem: (id) => {
      const item = get().items.find((candidate) => candidate.id === id);
      if (item) change({ editingItemId: id, config: item.config });
    },
    saveItem: () => {
      const { items, config, editingItemId } = get();
      change({
        items: items.map((item) => (item.id === editingItemId ? { ...item, config } : item)),
        editingItemId: null,
      });
    },
    cancelEdit: () => change({ editingItemId: null }),
    duplicateItem: (id) => {
      const { items } = get();
      const index = items.findIndex((item) => item.id === id);
      const item = items[index];
      if (item) change({ items: items.toSpliced(index + 1, 0, { ...item, id: newId() }) });
    },
    removeItem: (id) => {
      const { items, editingItemId } = get();
      change({
        items: items.filter((item) => item.id !== id),
        editingItemId: editingItemId === id ? null : editingItemId,
      });
    },

    patch: (patch, group) => change(patch, group),
    loadOffer: (offer) =>
      change({
        ...emptyOffer,
        items: offer.items.map(({ id, config }) => ({ id, config })),
        clientId: offer.clientId,
        lang: offer.lang,
        discountPct: offer.discountPct,
        offer,
      }),
    clear: () => change({ ...emptyOffer }),
  };
};

const pickData = ({
  config,
  editingItemId,
  items,
  clientId,
  lang,
  discountPct,
  offer,
  reprice,
}: Draft): DraftData => ({
  config,
  editingItemId,
  items,
  clientId,
  lang,
  discountPct,
  offer,
  reprice,
});

const VERSION = 1;

export const useDraft = create<Draft>()(
  persist(
    temporal(creator, {
      limit: HISTORY_LIMIT,
      partialize: pickData,
      handleSet: (save) => (pastState, replace, currentState, deltaState) => {
        const sameGroup = currentGroup !== undefined && currentGroup === lastGroup;
        lastGroup = currentGroup;
        if (sameGroup) return;
        // zundo types this as setState, but calls it with all four arguments
        (save as (...args: unknown[]) => void)(pastState, replace, currentState, deltaState);
      },
      wrapTemporal: (history) =>
        persist(history, {
          name: 'wc-history',
          version: VERSION,
          partialize: ({ pastStates, futureStates }) => ({ pastStates, futureStates }) as never,
        }) as never,
    }),
    { name: 'wc-draft', version: VERSION, partialize: pickData },
  ),
);

const history = () => useDraft.temporal.getState();

export function undo() {
  endGroup();
  history().undo();
}

export function redo() {
  endGroup();
  history().redo();
}

/** After saving to the database: going back must not bring an already saved offer again. */
export function finishDraft() {
  useDraft.getState().clear();
  endGroup();
  history().clear();
}

export const useHistory = <T>(selector: (state: TemporalState<DraftData>) => T) =>
  useStore(useDraft.temporal as never, selector as never) as T;

export const isDraftEmpty = (draft: DraftData) => draft.items.length === 0 && !draft.offer;
