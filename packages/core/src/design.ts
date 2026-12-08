import type { Hinge, Layout, Opening, Panel, Rect } from './window-types';

/**
 * A product drawn in the constructor: the frame is split by imposts into columns or rows, each
 * part is split again or filled with glass or a sandwich panel. A part may be a sash; what is
 * split inside a sash are its fills with bars between them, as a door with a glass top and a
 * sandwich bottom.
 */
export interface Cell {
  /** `fixed`, or a sash around the whole part. */
  opening: Opening;
  hinge: Hinge;
  /** A door leaf: door prices, door fittings and a threshold under it. Only for a sash. */
  door: boolean;
  /** Filling of a part that is not split. */
  fill: FillKind;
  split: Split | null;
}

export const FILLS = ['glass', 'sandwich'] as const;
export type FillKind = (typeof FILLS)[number];

export const SPLIT_DIRS = ['cols', 'rows'] as const;
export type SplitDir = (typeof SPLIT_DIRS)[number];

export interface Split {
  dir: SplitDir;
  parts: Section[];
}

export interface Section {
  /** Width of a column or height of a row in mm; null shares the rest equally. */
  size: number | null;
  cell: Cell;
}

/** Where a part is in the tree: indexes of sections from the frame down. */
export type CellPath = readonly number[];

export const MIN_SECTION = 100;

export const plainCell = (fill: FillKind = 'glass'): Cell => ({
  opening: 'fixed',
  hinge: 'left',
  door: false,
  fill,
  split: null,
});

/** Sizes of the sections along a span. Without an `auto` one the last takes what is left. */
export function sectionSizes(span: number, parts: readonly Section[]): number[] {
  const fixed = parts.reduce((sum, part) => sum + (part.size ?? 0), 0);
  const autos = parts.filter((part) => part.size === null).length;
  const auto = autos > 0 ? (span - fixed) / autos : 0;
  const sizes = parts.map((part) => part.size ?? auto);
  if (autos === 0 && sizes.length > 0) {
    sizes[sizes.length - 1] = span - fixed + (parts.at(-1)?.size ?? 0);
  }
  return sizes.map((size) => Math.max(size, 0));
}

/** Rectangles of the sections of a split part. */
export function sectionRects(rect: Rect, split: Split): Rect[] {
  const cols = split.dir === 'cols';
  let offset = 0;
  return sectionSizes(cols ? rect.width : rect.height, split.parts).map((size) => {
    const next = cols
      ? { x: rect.x + offset, y: rect.y, width: size, height: rect.height }
      : { x: rect.x, y: rect.y + offset, width: rect.width, height: size };
    offset += size;
    return next;
  });
}

/** Every part of the tree with its rectangle, the frame first. */
export function cellRects(root: Cell, width: number, height: number) {
  const result: { path: CellPath; rect: Rect; cell: Cell }[] = [];
  const walk = (cell: Cell, rect: Rect, path: CellPath) => {
    result.push({ path, rect, cell });
    if (!cell.split) return;
    const rects = sectionRects(rect, cell.split);
    cell.split.parts.forEach((part, i) => walk(part.cell, rects[i]!, [...path, i]));
  };
  walk(root, { x: 0, y: 0, width, height }, []);
  return result;
}

/** One frame; a sash with everything inside it is one panel, a fixed part is a panel of its own. */
export function designLayout(root: Cell, width: number, height: number): Layout {
  const frame = { x: 0, y: 0, width, height };
  const panels: Panel[] = [];
  const walk = (cell: Cell, rect: Rect, sash: Panel | null) => {
    let owner = sash;
    if (!owner && cell.opening !== 'fixed') {
      owner = { ...rect, opening: cell.opening, hinge: cell.hinge, door: cell.door, fills: [] };
      panels.push(owner);
    }
    if (cell.split) {
      const rects = sectionRects(rect, cell.split);
      cell.split.parts.forEach((part, i) => walk(part.cell, rects[i]!, owner));
    } else if (owner) {
      owner.fills.push({ ...rect, kind: cell.fill });
    } else {
      const fills = [{ ...rect, kind: cell.fill }];
      panels.push({ ...rect, opening: 'fixed', hinge: cell.hinge, door: false, fills });
    }
  };
  walk(root, frame, null);
  return { frames: [frame], panels };
}

/** What is wrong with the drawing, in words for the user. Empty when it can be made. */
export function designProblems(root: Cell, width: number, height: number): string[] {
  const problems = new Set<string>();
  const walk = (cell: Cell, rect: Rect, inSash: boolean) => {
    if (inSash && cell.opening !== 'fixed') problems.add('Внутри створки не может быть створки');
    if (!cell.split) return;
    const cols = cell.split.dir === 'cols';
    const span = Math.round(cols ? rect.width : rect.height);
    const { parts } = cell.split;
    if (parts.every((part) => part.size !== null)) {
      const sum = parts.reduce((total, part) => total + part.size!, 0);
      if (sum !== span) {
        problems.add(
          `${cols ? 'Колонки' : 'Ряды'}: ${parts.map((part) => part.size).join(' + ')} = ${sum} мм, ` +
            `а ${cols ? 'ширина' : 'высота'} ${span} мм. Оставьте один размер пустым — он займёт остаток`,
        );
      }
    }
    const rects = sectionRects(rect, cell.split);
    rects.forEach((r, i) => {
      if (Math.round(cols ? r.width : r.height) < MIN_SECTION) {
        problems.add(`Секция меньше ${MIN_SECTION} мм — проверьте размеры`);
      }
      walk(parts[i]!.cell, r, inSash || cell.opening !== 'fixed');
    });
  };
  walk(root, { x: 0, y: 0, width, height }, false);
  return [...problems];
}

/* ---------- editing: every function returns a new tree ---------- */

export const cellAt = (root: Cell, path: CellPath): Cell | undefined =>
  path.reduce<Cell | undefined>((cell, i) => cell?.split?.parts[i]?.cell, root);

function update(root: Cell, path: CellPath, change: (cell: Cell) => Cell): Cell {
  if (path.length === 0) return change(root);
  const [first, ...rest] = path;
  if (!root.split) return root;
  return {
    ...root,
    split: {
      ...root.split,
      parts: root.split.parts.map((part, i) =>
        i === first ? { ...part, cell: update(part.cell, rest, change) } : part,
      ),
    },
  };
}

const fixedInside = (cell: Cell): Cell => ({
  ...cell,
  opening: 'fixed',
  door: false,
  split: cell.split && {
    ...cell.split,
    parts: cell.split.parts.map((part) => ({ ...part, cell: fixedInside(part.cell) })),
  },
});

/** Opening, hinge, door or fill of one part. A sash makes everything inside it fixed. */
export function setCell(root: Cell, path: CellPath, patch: Partial<Omit<Cell, 'split'>>): Cell {
  return update(root, path, (cell) => {
    const next = { ...cell, ...patch };
    if (next.opening === 'fixed') next.door = false;
    if (next.opening !== 'fixed' && next.split) {
      next.split = {
        ...next.split,
        parts: next.split.parts.map((part) => ({ ...part, cell: fixedInside(part.cell) })),
      };
    }
    return next;
  });
}

/**
 * Puts an impost into a part. A plain fixed part next to others in the same direction becomes
 * two of them, a part split the same way gets one more section. Otherwise the part is split
 * inside: a sash stays around both halves, as a door leaf with a bar.
 */
export function splitCell(root: Cell, path: CellPath, dir: SplitDir): Cell {
  const cell = cellAt(root, path);
  if (!cell) return root;
  const parent = path.length > 0 ? cellAt(root, path.slice(0, -1)) : undefined;
  if (cell.opening === 'fixed' && !cell.split && parent?.split?.dir === dir) {
    const index = path.at(-1)!;
    return update(root, path.slice(0, -1), (owner) => {
      const parts = [...owner.split!.parts];
      const { size } = parts[index]!;
      const half = size === null ? null : Math.round(size / 2);
      const rest = size === null ? null : size - half!;
      parts.splice(index, 1, { size: half, cell }, { size: rest, cell: plainCell(cell.fill) });
      return { ...owner, split: { dir, parts } };
    });
  }
  const added = { size: null, cell: plainCell(cell.fill) };
  if (cell.split?.dir === dir) {
    return update(root, path, () => ({
      ...cell,
      split: { dir, parts: [...cell.split!.parts, added] },
    }));
  }
  const inner = cell.split
    ? { ...cell, opening: 'fixed' as const, door: false }
    : plainCell(cell.fill);
  return update(root, path, () => ({
    ...cell,
    split: { dir, parts: [{ size: null, cell: inner }, added] },
  }));
}

/** Removes a section; the last one left takes the place of the split. */
export function removeSection(root: Cell, path: CellPath): Cell {
  if (path.length === 0) return root;
  const index = path.at(-1)!;
  return update(root, path.slice(0, -1), (owner) => {
    const parts = owner.split!.parts.filter((_, i) => i !== index);
    if (parts.length === 1) {
      const only = parts[0]!.cell;
      return owner.opening === 'fixed' ? only : { ...owner, fill: only.fill, split: only.split };
    }
    if (parts.every((part) => part.size !== null)) parts[parts.length - 1]!.size = null;
    return { ...owner, split: { ...owner.split!, parts } };
  });
}

/** Size of a section in mm, or null for an equal share of the rest. */
export function setSectionSize(root: Cell, path: CellPath, size: number | null): Cell {
  if (path.length === 0) return root;
  const index = path.at(-1)!;
  return update(root, path.slice(0, -1), (owner) => ({
    ...owner,
    split: {
      ...owner.split!,
      parts: owner.split!.parts.map((part, i) => (i === index ? { ...part, size } : part)),
    },
  }));
}
