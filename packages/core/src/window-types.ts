import { type Cell, designLayout, type FillKind, plainCell, type Section } from './design';
import type { WindowConfig } from './schemas';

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
  'custom',
] as const;
export type WindowTypeId = (typeof WINDOW_TYPE_IDS)[number];

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Fill extends Rect {
  kind: FillKind;
}

/** A sash with its fills, or a fixed fill in the frame. */
export interface Panel extends Rect {
  opening: Opening;
  hinge: Hinge;
  /** A door leaf: door prices, door fittings and a threshold under it. */
  door: boolean;
  /** Glass and sandwich panels; the bars between them belong to the sash. */
  fills: Fill[];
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
  /** The product as the constructor draws it; null for the balcony block with its two frames. */
  design: ((config: WindowConfig) => Cell) | null;
  layout: (config: WindowConfig) => Layout;
  /** Width that gets a sill and a drip, or null when the product has neither. */
  sillWidth: ((config: WindowConfig) => number) | null;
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

const split = (dir: 'cols' | 'rows', parts: Section[]): Cell => ({
  ...plainCell(),
  split: { dir, parts },
});

/** Sash number `index` of the product, with its opening from the form. */
function sashCell(config: WindowConfig, index: number): Cell {
  const def = WINDOW_TYPES[config.type].sashes[index];
  return {
    ...plainCell(),
    opening: config.sashes[index] ?? 'fixed',
    hinge: !def || def.hinge === 'user' ? config.hinge : def.hinge,
  };
}

/** A door leaf: glass at the top, a bar, and the bottom of glass or a sandwich panel. */
const leafCell = (config: WindowConfig, index: number): Cell => ({
  ...sashCell(config, index),
  door: true,
  split: {
    dir: 'rows',
    parts: [
      { size: null, cell: plainCell() },
      { size: partSize(config, 'bottomHeight'), cell: plainCell(config.doorBottom ?? 'glass') },
    ],
  },
});

const withTransom = (config: WindowConfig, below: Cell, transom: boolean) =>
  transom
    ? split('rows', [
        { size: partSize(config, 'transomHeight'), cell: plainCell() },
        { size: null, cell: below },
      ])
    : below;

const row =
  (count: number, transom = false) =>
  (config: WindowConfig): Cell => {
    const sashes = Array.from({ length: count }, (_, i) => ({
      size: null,
      cell: sashCell(config, i),
    }));
    return withTransom(config, count === 1 ? sashes[0]!.cell : split('cols', sashes), transom);
  };

/** Door leaves side by side under an optional transom, with an optional side panel on the right. */
const doors =
  (count: number, { transom = false, side = false } = {}) =>
  (config: WindowConfig): Cell => {
    const leaves = Array.from({ length: count }, (_, i) => ({
      size: null,
      cell: leafCell(config, i),
    }));
    const main = withTransom(
      config,
      count === 1 ? leaves[0]!.cell : split('cols', leaves),
      transom,
    );
    if (!side) return main;
    return split('cols', [
      { size: null, cell: main },
      { size: partSize(config, 'sideWidth'), cell: plainCell() },
    ]);
  };

const fromDesign = (design: (config: WindowConfig) => Cell) => ({
  design,
  layout: (config: WindowConfig) => designLayout(design(config), config.width, config.height),
});

/** Each frame of the product with what is drawn in it; a balcony block has two. */
export function framesOf(config: WindowConfig): { frame: Rect; cell: Cell }[] {
  const { design } = WINDOW_TYPES[config.type];
  if (design) {
    return [
      { frame: { x: 0, y: 0, width: config.width, height: config.height }, cell: design(config) },
    ];
  }
  const doorWidth = partSize(config, 'doorWidth');
  const windowHeight = blockWindowHeight(config.height);
  return [
    { frame: { x: 0, y: 0, width: doorWidth, height: config.height }, cell: leafCell(config, 0) },
    {
      frame: { x: doorWidth, y: 0, width: config.width - doorWidth, height: windowHeight },
      cell: sashCell(config, 1),
    },
  ];
}

function blockLayout(config: WindowConfig): Layout {
  const layouts = framesOf(config).map(({ frame, cell }) => {
    const layout = designLayout(cell, frame.width, frame.height);
    const shift = <T extends Rect>(rect: T): T => ({ ...rect, x: rect.x + frame.x });
    return {
      frames: layout.frames.map(shift),
      panels: layout.panels.map((panel) => ({ ...shift(panel), fills: panel.fills.map(shift) })),
    };
  });
  return {
    frames: layouts.flatMap((layout) => layout.frames),
    panels: layouts.flatMap((layout) => layout.panels),
  };
}

/** Width of the door leaves that stand on the bottom of the frame: the threshold. */
export const thresholdWidth = (frame: Rect, panels: readonly Panel[]) =>
  Math.round(
    panels
      .filter((p) => p.door && p.x >= frame.x && p.x < frame.x + frame.width)
      .filter((p) => Math.abs(p.y + p.height - (frame.y + frame.height)) < 0.5)
      .reduce((sum, p) => sum + p.width, 0),
  );

const fullWidth = (config: WindowConfig) => config.width;

export const WINDOW_TYPES: Record<WindowTypeId, WindowTypeDef> = {
  single: {
    defaults: { width: 700, height: 1400, sashes: ['tiltTurn'] },
    sashes: [sash('sash', 'user')],
    ...fromDesign(row(1)),
    sillWidth: fullWidth,
    parts: [],
  },
  double: {
    defaults: { width: 1300, height: 1400, sashes: ['fixed', 'tiltTurn'] },
    sashes: [sash('left', 'left'), sash('right', 'right')],
    ...fromDesign(row(2)),
    sillWidth: fullWidth,
    parts: [],
  },
  doubleTransom: {
    defaults: { width: 1400, height: 2000, sashes: ['fixed', 'tiltTurn'] },
    sashes: [sash('left', 'left'), sash('right', 'right')],
    ...fromDesign(row(2, true)),
    sillWidth: fullWidth,
    parts: ['transomHeight'],
  },
  triple: {
    defaults: { width: 2000, height: 1400, sashes: ['fixed', 'tiltTurn', 'fixed'] },
    sashes: [sash('left', 'left'), sash('middle', 'left'), sash('right', 'right')],
    ...fromDesign(row(3)),
    sillWidth: fullWidth,
    parts: [],
  },
  balconyDoor: {
    defaults: { width: 750, height: 2150, sashes: ['tiltTurn'] },
    sashes: [sash('door', 'user')],
    ...fromDesign(doors(1)),
    sillWidth: null,
    parts: ['bottomHeight'],
  },
  balconyBlock: {
    defaults: { width: 2000, height: 2150, sashes: ['tiltTurn', 'fixed'] },
    sashes: [sash('door', 'left'), sash('window', 'right')],
    design: null,
    layout: blockLayout,
    sillWidth: (config) => config.width - partSize(config, 'doorWidth'),
    parts: ['doorWidth', 'bottomHeight'],
  },
  door: {
    defaults: { width: 900, height: 2100, sashes: ['turn'] },
    sashes: [sash('door', 'user')],
    ...fromDesign(doors(1)),
    sillWidth: null,
    parts: ['bottomHeight'],
  },
  doubleDoor: {
    defaults: { width: 1400, height: 2100, sashes: ['turn', 'turn'] },
    sashes: [sash('left', 'left', true), sash('right', 'right', true)],
    ...fromDesign(doors(2)),
    sillWidth: null,
    parts: ['bottomHeight'],
  },
  doorTransom: {
    defaults: { width: 1000, height: 2500, sashes: ['turn'] },
    sashes: [sash('door', 'user')],
    ...fromDesign(doors(1, { transom: true })),
    sillWidth: null,
    parts: ['transomHeight', 'bottomHeight'],
  },
  doorSide: {
    defaults: { width: 1300, height: 2100, sashes: ['turn'] },
    sashes: [sash('door', 'user')],
    ...fromDesign(doors(1, { side: true })),
    sillWidth: null,
    parts: ['sideWidth', 'bottomHeight'],
  },
  /** Drawn in the constructor. With a door it stands on the floor and has no sill. */
  custom: {
    defaults: { width: 1300, height: 1400, sashes: [] },
    sashes: [],
    ...fromDesign((config) => config.design ?? plainCell()),
    sillWidth: (config) => (hasDoor(config) ? 0 : config.width),
    parts: [],
  },
};

export const layoutOf = (config: WindowConfig) => WINDOW_TYPES[config.type].layout(config);

/** The product has a door leaf: a threshold is chosen for it. */
export const hasDoor = (config: WindowConfig) => layoutOf(config).panels.some((p) => p.door);

/** Area in mm². Integer, so the price does not collect floating point errors. */
export const areaMm2 = (config: WindowConfig): number =>
  layoutOf(config).frames.reduce((sum, frame) => sum + frame.width * frame.height, 0);
