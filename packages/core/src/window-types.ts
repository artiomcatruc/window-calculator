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
}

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
  layout: (width: number, height: number) => Layout;
  /** Width that gets a sill and a drip, or null when the product has neither. */
  sillWidth: ((width: number) => number) | null;
  /** The product includes a door part, charged once per piece. */
  hasDoor: boolean;
}

const WINDOW_OPENINGS = OPENINGS;
const DOOR_OPENINGS = ['turn', 'tiltTurn'] as const;

const sash = (role: SashRole, hinge: SashDef['hinge']): SashDef => ({
  role,
  hinge,
  openings: role === 'door' ? DOOR_OPENINGS : WINDOW_OPENINGS,
});

const TRANSOM_MAX_HEIGHT = 500;
const BLOCK_DOOR_MAX_WIDTH = 800;

const transomHeight = (height: number) => Math.round(Math.min(height * 0.3, TRANSOM_MAX_HEIGHT));

/** Balcony block proportions: the door takes 40 % of the width, the window 62 % of the height. */
export const blockDoorWidth = (width: number) =>
  Math.min(BLOCK_DOOR_MAX_WIDTH, Math.round(width * 0.4));
export const blockWindowHeight = (height: number) => Math.round(height * 0.62);

const rowLayout =
  (count: number, transom = false) =>
  (width: number, height: number): Layout => {
    const top = transom ? transomHeight(height) : 0;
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

const doorLayout = (width: number, height: number): Layout => {
  const rect = { x: 0, y: 0, width, height };
  return { frames: [rect], panels: [{ ...rect, sash: 0, door: true }] };
};

const blockLayout = (width: number, height: number): Layout => {
  const doorWidth = blockDoorWidth(width);
  const door = { x: 0, y: 0, width: doorWidth, height };
  const window = {
    x: doorWidth,
    y: 0,
    width: width - doorWidth,
    height: blockWindowHeight(height),
  };
  return {
    frames: [door, window],
    panels: [
      { ...door, sash: 0, door: true },
      { ...window, sash: 1, door: false },
    ],
  };
};

const fullWidth = (width: number) => width;

export const WINDOW_TYPES: Record<WindowTypeId, WindowTypeDef> = {
  single: {
    defaults: { width: 700, height: 1400, sashes: ['tiltTurn'] },
    sashes: [sash('sash', 'user')],
    layout: rowLayout(1),
    sillWidth: fullWidth,
    hasDoor: false,
  },
  double: {
    defaults: { width: 1300, height: 1400, sashes: ['fixed', 'tiltTurn'] },
    sashes: [sash('left', 'left'), sash('right', 'right')],
    layout: rowLayout(2),
    sillWidth: fullWidth,
    hasDoor: false,
  },
  doubleTransom: {
    defaults: { width: 1400, height: 2000, sashes: ['fixed', 'tiltTurn'] },
    sashes: [sash('left', 'left'), sash('right', 'right')],
    layout: rowLayout(2, true),
    sillWidth: fullWidth,
    hasDoor: false,
  },
  triple: {
    defaults: { width: 2000, height: 1400, sashes: ['fixed', 'tiltTurn', 'fixed'] },
    sashes: [sash('left', 'left'), sash('middle', 'left'), sash('right', 'right')],
    layout: rowLayout(3),
    sillWidth: fullWidth,
    hasDoor: false,
  },
  balconyDoor: {
    defaults: { width: 750, height: 2150, sashes: ['tiltTurn'] },
    sashes: [sash('door', 'user')],
    layout: doorLayout,
    sillWidth: null,
    hasDoor: true,
  },
  balconyBlock: {
    defaults: { width: 2000, height: 2150, sashes: ['tiltTurn', 'fixed'] },
    sashes: [sash('door', 'left'), sash('window', 'right')],
    layout: blockLayout,
    sillWidth: (width) => width - blockDoorWidth(width),
    hasDoor: true,
  },
};

/** Area in mm². Integer, so the price does not collect floating point errors. */
export const areaMm2 = (type: WindowTypeId, width: number, height: number): number =>
  WINDOW_TYPES[type]
    .layout(width, height)
    .frames.reduce((sum, frame) => sum + frame.width * frame.height, 0);
