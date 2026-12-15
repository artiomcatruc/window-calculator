import { positionTitle } from './describe';
import type { Lang } from './lang';
import type { PriceList, WindowConfig } from './schemas';
import { layoutOf, type Layout, type Panel, type Rect } from './window-types';
import { readingOrder } from './workshop';

export interface SketchOptions {
  /** Draw the width and height next to the window. */
  dims?: boolean;
  /** Larger numbers for a small sketch. 1 is for a sketch across the screen. */
  dimScale?: number;
  /** Colour of the dimensions. The PDF needs a real colour instead of currentColor. */
  ink?: string;
  fontFamily?: string;
  lang?: Lang;
  /** Shade of the profile, #rrggbb; white when missing. */
  color?: string;
  /** With `dims`: a chain of every section under and next to the window, then the whole size. */
  chains?: boolean;
  /** Numbers of the parts as in the list for the workshop. */
  numbers?: boolean;
}

/** Shade of the colour chosen for the position, if the price list has one. */
export const profileColor = (config: WindowConfig, prices: PriceList) =>
  prices.colors.find((color) => color.id === config.colorId)?.hex;

const COLORS = {
  frame: '#fbfcfd',
  frameLine: '#55626c',
  glass: '#cfe6f5',
  glassLine: '#7aa9c9',
  glare: '#ffffff',
  doorPanel: '#e2e7ea',
  doorPanelLine: '#8c979f',
  opening: '#2f80b8',
  handle: '#e4572e',
};

const n = (value: number) => String(Math.round(value * 100) / 100);

const escapeXml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char,
  );

const rect = (r: Rect, attrs: string) =>
  `<rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.width)}" height="${n(r.height)}" ${attrs}/>`;

const inset = (r: Rect, by: number): Rect => ({
  x: r.x + by,
  y: r.y + by,
  width: r.width - by * 2,
  height: r.height - by * 2,
});

/** A fill inside the box of its panel: inner edges keep a gap for the bar between fills. */
function fillBox(fill: Rect, panel: Rect, box: Rect, gap: number): Rect {
  const at = (a: number, b: number) => Math.abs(a - b) < 0.5;
  const left = at(fill.x, panel.x) ? box.x : fill.x + gap;
  const top = at(fill.y, panel.y) ? box.y : fill.y + gap;
  const right = at(fill.x + fill.width, panel.x + panel.width)
    ? box.x + box.width
    : fill.x + fill.width - gap;
  const bottom = at(fill.y + fill.height, panel.y + panel.height)
    ? box.y + box.height
    : fill.y + fill.height - gap;
  return { x: left, y: top, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0) };
}

function drawPanel(panel: Panel, frame: number, profile: string): string {
  let svg = '';
  let box = inset(panel, frame * 0.5);

  if (panel.opening === 'fixed') {
    svg += rect(box, `fill="none" stroke="${COLORS.frameLine}" stroke-width="${n(frame * 0.06)}"`);
    box = inset(box, frame * 0.15);
  } else {
    svg += rect(
      box,
      `fill="${profile}" stroke="${COLORS.frameLine}" stroke-width="${n(frame * 0.09)}"`,
    );
    box = inset(box, frame * 0.5);
  }

  for (const fill of panel.fills) {
    const r = fillBox(fill, panel, box, frame * 0.15);
    if (fill.kind === 'sandwich') {
      svg += rect(
        r,
        `fill="${COLORS.doorPanel}" stroke="${COLORS.doorPanelLine}" stroke-width="${n(frame * 0.05)}"`,
      );
      continue;
    }
    svg += rect(
      r,
      `fill="${COLORS.glass}" stroke="${COLORS.glassLine}" stroke-width="${n(frame * 0.05)}"`,
    );
    const bottom = n(r.y + r.height);
    svg += `<path d="M${n(r.x + r.width * 0.12)} ${bottom}L${n(r.x + r.width * 0.5)} ${n(r.y)}L${n(r.x + r.width * 0.66)} ${n(r.y)}L${n(r.x + r.width * 0.28)} ${bottom}Z" fill="${COLORS.glare}" opacity="0.4"/>`;
  }

  if (panel.opening === 'fixed') return svg;

  const { x, y, width, height } = box;
  const hingeLeft = panel.hinge === 'left';
  const hingeX = hingeLeft ? x : x + width;
  const handleX = hingeLeft ? x + width : x;
  const line = frame * 0.07;
  svg += `<path d="M${n(handleX)} ${n(y)}L${n(hingeX)} ${n(y + height / 2)}L${n(handleX)} ${n(y + height)}" fill="none" stroke="${COLORS.opening}" stroke-width="${n(line)}"/>`;
  if (panel.opening === 'tiltTurn') {
    svg += `<path d="M${n(x)} ${n(y)}L${n(x + width / 2)} ${n(y + height)}L${n(x + width)} ${n(y)}" fill="none" stroke="${COLORS.opening}" stroke-width="${n(line)}" stroke-dasharray="${n(line * 4)} ${n(line * 3)}"/>`;
  }
  svg += `<rect x="${n(hingeLeft ? handleX - frame * 0.3 : handleX + frame * 0.1)}" y="${n(y + height / 2 - frame * 0.7)}" width="${n(frame * 0.2)}" height="${n(frame * 1.4)}" rx="${n(frame * 0.08)}" fill="${COLORS.handle}"/>`;
  return svg;
}

/** Sizes of the drawing: the constructor puts its own layer over it with the same viewBox. */
export function sketchScale(
  config: Pick<WindowConfig, 'width' | 'height'>,
  { dims = false, dimScale = 1 }: Pick<SketchOptions, 'dims' | 'dimScale'> = {},
) {
  const { width, height } = config;
  const frame = Math.round(Math.min(width, height) * 0.045) + 24;
  const font = Math.round(Math.max(width, height) * 0.05 * dimScale);
  const pad = dims ? font * 2.3 : frame * 0.4;
  const viewBox = [-pad, -pad, width + pad * 2, height + pad * 2].map(n).join(' ');
  return { frame, font, viewBox };
}

/** Room for one or two rows of dimensions under and to the right of the window, little elsewhere. */
function chainViewBox(layout: Layout, width: number, height: number, font: number) {
  const room = (axis: 'x' | 'y') =>
    font * (edges(layout, width, height, axis).length > 2 ? 4.8 : 2.3);
  const start = font * 0.6;
  return [-start, -start, width + start + room('y'), height + start + room('x')].map(n).join(' ');
}

/**
 * Points of the chain under the window (x) or to the right of it (y), in whole mm: the edges of
 * the frames on the bottom line or at the right edge, of their sashes and bars. So the bar of the
 * door in a balcony block does not get mixed with the bottom of the window next to it.
 */
function edges(layout: Layout, width: number, height: number, axis: 'x' | 'y'): number[] {
  const along = axis === 'x' ? 'width' : 'height';
  const outer = layout.frames.filter((f) =>
    axis === 'x' ? Math.round(f.y + f.height) === height : Math.round(f.x + f.width) === width,
  );
  const inside = (r: Rect) =>
    outer.some(
      (f) =>
        r.x > f.x - 0.5 &&
        r.x + r.width < f.x + f.width + 0.5 &&
        r.y > f.y - 0.5 &&
        r.y + r.height < f.y + f.height + 0.5,
    );
  const panels = layout.panels.filter(inside);
  const rects = [...outer, ...panels, ...panels.flatMap((panel) => panel.fills)];
  const all = rects.flatMap((r) => [Math.round(r[axis]), Math.round(r[axis] + r[along])]);
  return [...new Set([0, axis === 'x' ? width : height, ...all])].sort((a, b) => a - b);
}

/**
 * Dimension lines under and to the right of the window. A chain of sections comes first when
 * there is more than one, the whole size goes on the outside. Small sections get smaller numbers.
 */
function chainDims(layout: Layout, width: number, height: number, font: number, ink: string) {
  const stroke = `stroke="${ink}" stroke-width="${n(font * 0.06)}"`;
  const tick = font * 0.3;
  let lines = '';
  let texts = '';
  const row = (points: number[], offset: number, across: boolean) => {
    const line = (across ? height : width) + font * (0.5 + offset * 2);
    const base = line + font * 1.1;
    const [first, last] = [points[0]!, points.at(-1)!];
    lines += across ? `M${n(first)} ${n(line)}H${n(last)}` : `M${n(line)} ${n(first)}V${n(last)}`;
    for (const point of points) {
      lines += across
        ? `M${n(point)} ${n(line - tick)}V${n(line + tick)}`
        : `M${n(line - tick)} ${n(point)}H${n(line + tick)}`;
    }
    points.slice(1).forEach((point, i) => {
      const size = point - points[i]!;
      const middle = (point + points[i]!) / 2;
      const fit = Math.min(font, size / (String(size).length * 0.62));
      texts += across
        ? `<text x="${n(middle)}" y="${n(base)}" font-size="${n(fit)}">${size}</text>`
        : `<text transform="translate(${n(base)} ${n(middle)}) rotate(-90)" font-size="${n(fit)}">${size}</text>`;
    });
  };
  for (const across of [true, false]) {
    const points = edges(layout, width, height, across ? 'x' : 'y');
    const whole = [0, across ? width : height];
    if (points.length > 2) {
      row(points, 0, across);
      row(whole, 1, across);
    } else {
      row(whole, 0, across);
    }
  }
  return `<path d="${lines}" fill="none" ${stroke}/><g fill="${ink}" text-anchor="middle">${texts}</g>`;
}

/** A number in a circle in the middle of each part, in the order of the workshop list. */
function partNumbers(panels: readonly Panel[], font: number, ink: string) {
  return [...panels]
    .sort(readingOrder)
    .map((panel, i) => {
      const r = Math.min(font * 0.6, panel.width * 0.2, panel.height * 0.2);
      const cx = panel.x + panel.width / 2;
      const cy = panel.y + panel.height / 2;
      return (
        `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="#ffffff" stroke="${ink}" stroke-width="${n(r * 0.1)}"/>` +
        `<text x="${n(cx)}" y="${n(cy + r * 0.38)}" font-size="${n(r * 1.1)}" font-weight="bold" fill="${ink}" text-anchor="middle">${i + 1}</text>`
      );
    })
    .join('');
}

/**
 * The sketch as an SVG string: the same drawing goes to the screen and to the PDF.
 * The turn mark points at the hinge, as on the screen of the original template.
 */
export function sketchSvg(config: WindowConfig, options: SketchOptions = {}): string {
  const {
    dims = false,
    dimScale = 1,
    ink = 'currentColor',
    fontFamily = 'sans-serif',
    lang = 'ru',
    chains = false,
    numbers = false,
  } = options;
  const profile = escapeXml(options.color ?? COLORS.frame);
  const { width, height } = config;
  const layout = layoutOf(config);
  const { frames, panels } = layout;

  const scale = sketchScale(config, { dims, dimScale });
  const { frame, font } = scale;
  const viewBox = dims && chains ? chainViewBox(layout, width, height, font) : scale.viewBox;

  let svg = frames
    .map((r) =>
      rect(r, `fill="${profile}" stroke="${COLORS.frameLine}" stroke-width="${n(frame * 0.14)}"`),
    )
    .join('');
  svg += panels.map((panel) => drawPanel(panel, frame, profile)).join('');

  if (numbers) svg += partNumbers(panels, font, escapeXml(ink));

  if (dims && chains) {
    svg += `<g font-family="${escapeXml(fontFamily)}">${chainDims(layout, width, height, font, escapeXml(ink))}</g>`;
  } else if (dims) {
    svg += `<path d="M0 ${n(height + font * 0.5)}H${n(width)}M${n(width + font * 0.5)} 0V${n(height)}" fill="none" stroke="${escapeXml(ink)}" stroke-width="${n(font * 0.06)}"/>`;
    svg += `<g fill="${escapeXml(ink)}" font-family="${escapeXml(fontFamily)}" font-size="${font}" text-anchor="middle"><text x="${n(width / 2)}" y="${n(height + font * 1.6)}">${width}</text><text transform="translate(${n(width + font * 1.5)} ${n(height / 2)}) rotate(-90)">${height}</text></g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeXml(positionTitle(config, lang))}">${svg}</svg>`;
}
