import { positionTitle } from './describe';
import type { Lang } from './lang';
import type { WindowConfig } from './schemas';
import { type Hinge, layoutOf, type Panel, type Rect, WINDOW_TYPES } from './window-types';

export interface SketchOptions {
  /** Draw the width and height next to the window. */
  dims?: boolean;
  /** Larger numbers for a small sketch. 1 is for a sketch across the screen. */
  dimScale?: number;
  /** Colour of the dimensions. The PDF needs a real colour instead of currentColor. */
  ink?: string;
  fontFamily?: string;
  lang?: Lang;
}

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

function hingeSide(config: WindowConfig, sashIndex: number): Hinge {
  const hinge = WINDOW_TYPES[config.type].sashes[sashIndex]?.hinge ?? 'left';
  return hinge === 'user' ? config.hinge : hinge;
}

function drawPanel(config: WindowConfig, panel: Panel, frame: number): string {
  const opening = panel.sash === null ? 'fixed' : (config.sashes[panel.sash] ?? 'fixed');
  let svg = '';
  let box = inset(panel, frame * 0.5);

  if (opening === 'fixed') {
    svg += rect(box, `fill="none" stroke="${COLORS.frameLine}" stroke-width="${n(frame * 0.06)}"`);
    box = inset(box, frame * 0.15);
  } else {
    svg += rect(
      box,
      `fill="${COLORS.frame}" stroke="${COLORS.frameLine}" stroke-width="${n(frame * 0.09)}"`,
    );
    box = inset(box, frame * 0.5);
  }

  const { x, y, width, height } = box;
  let glassHeight = height;
  if (panel.bottom !== undefined) {
    const gap = frame * 0.3;
    glassHeight = Math.max(height * (1 - panel.bottom / panel.height) - gap / 2, 0);
    const sandwich = config.doorBottom === 'sandwich';
    svg += rect(
      { x, y: y + glassHeight + gap, width, height: Math.max(height - glassHeight - gap, 0) },
      sandwich
        ? `fill="${COLORS.doorPanel}" stroke="${COLORS.doorPanelLine}" stroke-width="${n(frame * 0.05)}"`
        : `fill="${COLORS.glass}" stroke="${COLORS.glassLine}" stroke-width="${n(frame * 0.05)}"`,
    );
  }
  svg += rect(
    { x, y, width, height: glassHeight },
    `fill="${COLORS.glass}" stroke="${COLORS.glassLine}" stroke-width="${n(frame * 0.05)}"`,
  );
  const bottom = n(y + glassHeight);
  svg += `<path d="M${n(x + width * 0.12)} ${bottom}L${n(x + width * 0.5)} ${n(y)}L${n(x + width * 0.66)} ${n(y)}L${n(x + width * 0.28)} ${bottom}Z" fill="${COLORS.glare}" opacity="0.4"/>`;

  if (opening === 'fixed' || panel.sash === null) return svg;

  const hingeLeft = hingeSide(config, panel.sash) === 'left';
  const hingeX = hingeLeft ? x : x + width;
  const handleX = hingeLeft ? x + width : x;
  const line = frame * 0.07;
  svg += `<path d="M${n(handleX)} ${n(y)}L${n(hingeX)} ${n(y + height / 2)}L${n(handleX)} ${n(y + height)}" fill="none" stroke="${COLORS.opening}" stroke-width="${n(line)}"/>`;
  if (opening === 'tiltTurn') {
    svg += `<path d="M${n(x)} ${n(y)}L${n(x + width / 2)} ${n(y + height)}L${n(x + width)} ${n(y)}" fill="none" stroke="${COLORS.opening}" stroke-width="${n(line)}" stroke-dasharray="${n(line * 4)} ${n(line * 3)}"/>`;
  }
  svg += `<rect x="${n(hingeLeft ? handleX - frame * 0.3 : handleX + frame * 0.1)}" y="${n(y + height / 2 - frame * 0.7)}" width="${n(frame * 0.2)}" height="${n(frame * 1.4)}" rx="${n(frame * 0.08)}" fill="${COLORS.handle}"/>`;
  return svg;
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
  const { width, height } = config;
  const { frames, panels } = layoutOf(config);

  const frame = Math.round(Math.min(width, height) * 0.045) + 24;
  const font = Math.round(Math.max(width, height) * 0.05 * dimScale);
  const pad = dims ? font * 2.3 : frame * 0.4;

  let svg = frames
    .map((r) =>
      rect(
        r,
        `fill="${COLORS.frame}" stroke="${COLORS.frameLine}" stroke-width="${n(frame * 0.14)}"`,
      ),
    )
    .join('');
  svg += panels.map((panel) => drawPanel(config, panel, frame)).join('');

  if (dims) {
    svg += `<path d="M0 ${n(height + font * 0.5)}H${n(width)}M${n(width + font * 0.5)} 0V${n(height)}" fill="none" stroke="${escapeXml(ink)}" stroke-width="${n(font * 0.06)}"/>`;
    svg += `<g fill="${escapeXml(ink)}" font-family="${escapeXml(fontFamily)}" font-size="${font}" text-anchor="middle"><text x="${n(width / 2)}" y="${n(height + font * 1.6)}">${width}</text><text transform="translate(${n(width + font * 1.5)} ${n(height / 2)}) rotate(-90)">${height}</text></g>`;
  }

  const viewBox = [-pad, -pad, width + pad * 2, height + pad * 2].map(n).join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeXml(positionTitle(config, lang))}">${svg}</svg>`;
}
