export const OPENINGS = ['fixed', 'turn', 'tiltTurn'] as const;
export type Opening = (typeof OPENINGS)[number];

export type Hinge = 'left' | 'right';

export const WINDOW_TYPE_IDS = [
  'single',
  'double',
  'doubleTransom',
  'triple',
  'balconyDoor',
  'balconyBlock',
  'door',
  'doubleDoor',
  'doorTransom',
  'doorSide',
] as const;
export type WindowTypeId = (typeof WINDOW_TYPE_IDS)[number];

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Panel extends Rect {
  /** Index in `WindowConfig.sashes`, or null for a panel that never opens (transom). */
  sash: number | null;
  door: boolean;
  /** Height of the bottom of a door leaf, glass or a sandwich panel, in mm. */
  bottom?: number;
}

/** Sizes of parts entered by hand, in mm. */
export const PARTS = ['doorWidth', 'transomHeight', 'sideWidth', 'bottomHeight'] as const;
export type Part = (typeof PARTS)[number];

/** A product with its sizes; a part not entered by hand takes the usual proportion. */
export type Sized = { type: WindowTypeId; width: number; height: number } & {
  [part in Part]?: number;
};

export interface Layout {
  /** Outer frames, in millimetres. The price area is the sum of their areas. */
  frames: Rect[];
  panels: Panel[];
}

export type SashRole = 'sash' | 'left' | 'middle' | 'right' | 'door' | 'window';

export interface SashDef {
  role: SashRole;
  /** 'user' means the hinge side is chosen in the form. */
  hinge: Hinge | 'user';
  openings: readonly Opening[];
}

/**
 * A product is described by data: to add a new one, add its id, its entry here and
 * its names in the dictionary. Pricing and the sketch need no changes.
 */
export interface WindowTypeDef {
  defaults: { width: number; height: number; sashes: Opening[] };
  sashes: readonly SashDef[];
  layout: (product: Sized) => Layout;
  /** Width that gets a sill and a drip, or null when the product has neither. */
  sillWidth: ((product: Sized) => number) | null;
  /** The product has a door: its bottom and threshold are chosen in the form. */
  hasDoor: boolean;
  /** Parts whose size can be entered by hand. */
  parts: readonly Part[];
}

const WINDOW_OPENINGS = OPENINGS;
const DOOR_OPENINGS = ['turn', 'tiltTurn'] as const;

const sash = (role: SashRole, hinge: SashDef['hinge'], door = role === 'door'): SashDef => ({
  role,
  hinge,
  openings: door ? DOOR_OPENINGS : WINDOW_OPENINGS,
});

/** Every part and what is left next to it are at least this size. */
const MIN_PART = 200;

const leafHeight = (product: Sized) =>
  WINDOW_TYPES[product.type].parts.includes('transomHeight')
    ? product.height - partSize(product, 'transomHeight')
    : product.height;

/** The size of a part: entered by hand or the usual one. */
export function partSize(product: Sized, part: Part): number {
  const given = product[part];
  if (given !== undefined) return given;
  const { width, height } = product;
  if (part === 'doorWidth') return Math.min(800, Math.round(width * 0.4));
  if (part === 'transomHeight') return Math.round(Math.min(height * 0.3, 500));
  if (part === 'sideWidth') return Math.min(500, Math.round(width * 0.3));
  return Math.round(leafHeight(product) * 0.4);
}

/** Sizes a part may have so that it and the rest are at least 200 mm. */
export function partRange(product: Sized, part: Part) {
  const span =
    part === 'bottomHeight'
      ? leafHeight(product)
      : part === 'transomHeight'
        ? product.height
        : product.width;
  return { min: MIN_PART, max: span - MIN_PART };
}

/** The window of a balcony block takes 62 % of the height. */
const blockWindowHeight = (height: number) => Math.round(height * 0.62);

const doorLeaf = (product: Sized, rect: Rect, sashIndex: number): Panel => ({
  ...rect,
  sash: sashIndex,
  door: true,
  bottom: partSize(product, 'bottomHeight'),
});

const rowLayout =
  (count: number, transom = false) =>
  (product: Sized): Layout => {
    const { width, height } = product;
    const top = transom ? partSize(product, 'transomHeight') : 0;
    const panels: Panel[] = [];
    if (transom) panels.push({ x: 0, y: 0, width, height: top, sash: null, door: false });
    for (let i = 0; i < count; i++) {
      panels.push({
        x: (i * width) / count,
        y: top,
        width: width / count,
        height: height - top,
        sash: i,
        door: false,
      });
    }
    return { frames: [{ x: 0, y: 0, width, height }], panels };
  };

/** Door leaves side by side under an optional transom, with an optional side panel on the right. */
const doorLayout =
  (leaves: number, { transom = false, side = false } = {}) =>
  (product: Sized): Layout => {
    const { width, height } = product;
    const top = transom ? partSize(product, 'transomHeight') : 0;
    const sideWidth = side ? partSize(product, 'sideWidth') : 0;
    const leafWidth = (width - sideWidth) / leaves;
    const panels: Panel[] = [];
    if (transom) panels.push({ x: 0, y: 0, width, height: top, sash: null, door: false });
    for (let i = 0; i < leaves; i++) {
      const rect = { x: i * leafWidth, y: top, width: leafWidth, height: height - top };
      panels.push(doorLeaf(product, rect, i));
    }
    if (side) {
      panels.push({
        x: width - sideWidth,
        y: 0,
        width: sideWidth,
        height,
        sash: null,
        door: false,
      });
    }
    return { frames: [{ x: 0, y: 0, width, height }], panels };
  };

const blockLayout = (product: Sized): Layout => {
  const { width, height } = product;
  const doorWidth = partSize(product, 'doorWidth');
  const door = { x: 0, y: 0, width: doorWidth, height };
  const window = {
    x: doorWidth,
    y: 0,
    width: width - doorWidth,
    height: blockWindowHeight(height),
  };
  return {
    frames: [door, window],
    panels: [doorLeaf(product, door, 0), { ...window, sash: 1, door: false }],
  };
};

const fullWidth = (product: Sized) => product.width;

export const WINDOW_TYPES: Record<WindowTypeId, WindowTypeDef> = {
  single: {
    defaults: { width: 700, height: 1400, sashes: ['tiltTurn'] },
    sashes: [sash('sash', 'user')],
    layout: rowLayout(1),
    sillWidth: fullWidth,
    hasDoor: false,
    parts: [],
  },
  double: {
    defaults: { width: 1300, height: 1400, sashes: ['fixed', 'tiltTurn'] },
    sashes: [sash('left', 'left'), sash('right', 'right')],
    layout: rowLayout(2),
    sillWidth: fullWidth,
    hasDoor: false,
    parts: [],
  },
  doubleTransom: {
    defaults: { width: 1400, height: 2000, sashes: ['fixed', 'tiltTurn'] },
    sashes: [sash('left', 'left'), sash('right', 'right')],
    layout: rowLayout(2, true),
    sillWidth: fullWidth,
    hasDoor: false,
    parts: ['transomHeight'],
  },
  triple: {
    defaults: { width: 2000, height: 1400, sashes: ['fixed', 'tiltTurn', 'fixed'] },
    sashes: [sash('left', 'left'), sash('middle', 'left'), sash('right', 'right')],
    layout: rowLayout(3),
    sillWidth: fullWidth,
    hasDoor: false,
    parts: [],
  },
  balconyDoor: {
    defaults: { width: 750, height: 2150, sashes: ['tiltTurn'] },
    sashes: [sash('door', 'user')],
    layout: doorLayout(1),
    sillWidth: null,
    hasDoor: true,
    parts: ['bottomHeight'],
  },
  balconyBlock: {
    defaults: { width: 2000, height: 2150, sashes: ['tiltTurn', 'fixed'] },
    sashes: [sash('door', 'left'), sash('window', 'right')],
    layout: blockLayout,
    sillWidth: (product) => product.width - partSize(product, 'doorWidth'),
    hasDoor: true,
    parts: ['doorWidth', 'bottomHeight'],
  },
  door: {
    defaults: { width: 900, height: 2100, sashes: ['turn'] },
    sashes: [sash('door', 'user')],
    layout: doorLayout(1),
    sillWidth: null,
    hasDoor: true,
    parts: ['bottomHeight'],
  },
  doubleDoor: {
    defaults: { width: 1400, height: 2100, sashes: ['turn', 'turn'] },
    sashes: [sash('left', 'left', true), sash('right', 'right', true)],
    layout: doorLayout(2),
    sillWidth: null,
    hasDoor: true,
    parts: ['bottomHeight'],
  },
  doorTransom: {
    defaults: { width: 1000, height: 2500, sashes: ['turn'] },
    sashes: [sash('door', 'user')],
    layout: doorLayout(1, { transom: true }),
    sillWidth: null,
    hasDoor: true,
    parts: ['transomHeight', 'bottomHeight'],
  },
  doorSide: {
    defaults: { width: 1300, height: 2100, sashes: ['turn'] },
    sashes: [sash('door', 'user')],
    layout: doorLayout(1, { side: true }),
    sillWidth: null,
    hasDoor: true,
    parts: ['sideWidth', 'bottomHeight'],
  },
};

export const layoutOf = (product: Sized) => WINDOW_TYPES[product.type].layout(product);

/** Area in mm². Integer, so the price does not collect floating point errors. */
export const areaMm2 = (product: Sized): number =>
  layoutOf(product).frames.reduce((sum, frame) => sum + frame.width * frame.height, 0);
