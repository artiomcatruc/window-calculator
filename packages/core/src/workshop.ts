import { type Cell, sectionRects } from './design';
import type { WindowConfig } from './schemas';
import { type Fill, framesOf, type Panel, type Rect, thresholdWidth } from './window-types';

/**
 * An impost of a frame or a bar of a sash: its length and where its axis is, from the left edge
 * (a vertical one) or the top edge (a horizontal one) of its frame or sash.
 */
export interface Piece {
  dir: 'v' | 'h';
  length: number;
  at: number;
}

export interface WorkshopFrame extends Rect {
  door: boolean;
  imposts: Piece[];
  /** Width of the door leaves standing on the bottom of the frame, 0 without a door. */
  threshold: number;
}

/** A sash or a fixed part, as numbered on the sketch. */
export interface WorkshopPart extends Panel {
  bars: Piece[];
}

export interface WorkshopSizes {
  frames: WorkshopFrame[];
  parts: WorkshopPart[];
}

/** Parts are numbered row by row from the top left corner, the same on the sketch and the list. */
export const readingOrder = (a: Rect, b: Rect) =>
  Math.round(a.y) - Math.round(b.y) || Math.round(a.x) - Math.round(b.x);

/** Whole millimetres by the edges, so that the sizes next to each other add up to the whole. */
const snap = <T extends Rect>(rect: T): T => ({
  ...rect,
  x: Math.round(rect.x),
  y: Math.round(rect.y),
  width: Math.round(rect.x + rect.width) - Math.round(rect.x),
  height: Math.round(rect.y + rect.height) - Math.round(rect.y),
});

/**
 * Every size of the product for the workshop, by the sizes of the drawing: from the edge of the
 * frame to the axis of an impost, without the profile. The same tree as the price, so the
 * workshop gets what the client pays for.
 */
export function workshopSizes(config: WindowConfig): WorkshopSizes {
  const frames: WorkshopFrame[] = [];
  const parts: WorkshopPart[] = [];

  for (const { frame, cell: root } of framesOf(config)) {
    const imposts: Piece[] = [];
    const inFrame: WorkshopPart[] = [];
    const walk = (cell: Cell, rect: Rect, sash: WorkshopPart | null) => {
      let owner = sash;
      if (!owner && cell.opening !== 'fixed') {
        const { opening, hinge, door } = cell;
        owner = { ...rect, opening, hinge, door, fills: [], bars: [] };
        inFrame.push(owner);
      }
      if (!cell.split) {
        const fill: Fill = { ...rect, kind: cell.fill };
        const fixed = { opening: 'fixed', hinge: cell.hinge, door: false } as const;
        if (owner) owner.fills.push(fill);
        else inFrame.push({ ...rect, ...fixed, fills: [fill], bars: [] });
        return;
      }
      const rects = sectionRects(rect, cell.split);
      const base = snap(owner ?? frame);
      const edges = snap(rect);
      for (const next of rects.slice(1)) {
        const at = snap(next);
        (owner?.bars ?? imposts).push(
          cell.split.dir === 'cols'
            ? { dir: 'v', length: edges.height, at: at.x - base.x }
            : { dir: 'h', length: edges.width, at: at.y - base.y },
        );
      }
      cell.split.parts.forEach((part, i) => walk(part.cell, rects[i]!, owner));
    };
    walk(root, frame, null);
    frames.push({
      ...snap(frame),
      door: inFrame.some((part) => part.door),
      imposts,
      threshold: thresholdWidth(frame, inFrame),
    });
    parts.push(...inFrame);
  }

  return {
    frames,
    parts: parts.sort(readingOrder).map((part) => ({ ...snap(part), fills: part.fills.map(snap) })),
  };
}
