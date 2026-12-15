import { positionTitle } from './describe';
import type { Lang } from './lang';
import type { PriceList, WindowConfig } from './schemas';
import { layoutOf, type Panel, type Rect } from './window-types';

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
  } = options;
  const profile = escapeXml(options.color ?? COLORS.frame);
  const { width, height } = config;
  const { frames, panels } = layoutOf(config);

  const { frame, font, viewBox } = sketchScale(config, { dims, dimScale });

  let svg = frames
    .map((r) =>
      rect(r, `fill="${profile}" stroke="${COLORS.frameLine}" stroke-width="${n(frame * 0.14)}"`),
    )
    .join('');
  svg += panels.map((panel) => drawPanel(panel, frame, profile)).join('');

  if (dims) {
    svg += `<path d="M0 ${n(height + font * 0.5)}H${n(width)}M${n(width + font * 0.5)} 0V${n(height)}" fill="none" stroke="${escapeXml(ink)}" stroke-width="${n(font * 0.06)}"/>`;
    svg += `<g fill="${escapeXml(ink)}" font-family="${escapeXml(fontFamily)}" font-size="${font}" text-anchor="middle"><text x="${n(width / 2)}" y="${n(height + font * 1.6)}">${width}</text><text transform="translate(${n(width + font * 1.5)} ${n(height / 2)}) rotate(-90)">${height}</text></g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeXml(positionTitle(config, lang))}">${svg}</svg>`;
}
