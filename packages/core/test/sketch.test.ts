import { describe, expect, it } from 'vitest';
import { sketchSvg, WINDOW_TYPE_IDS, WINDOW_TYPES } from '../src';
import { config } from './helpers';

const count = (svg: string, part: string) => svg.split(part).length - 1;
const HANDLE = 'fill="#e4572e"';
const TILT = 'stroke-dasharray';

describe('sketchSvg', () => {
  it.each(WINDOW_TYPE_IDS)('draws %s with valid numbers', (type) => {
    const svg = sketchSvg(config(type), { dims: true });
    expect(svg).toMatch(/^<svg [^>]+>.*<\/svg>$/);
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    expect(svg).not.toMatch(/(width|height)="-/);
  });

  it.each(WINDOW_TYPE_IDS)('draws %s at the smallest and largest size', (type) => {
    for (const [width, height] of [
      [300, 300],
      [6000, 3500],
      [300, 3500],
      [6000, 300],
    ] as const) {
      expect(sketchSvg(config(type, { width, height }))).not.toMatch(/NaN|(width|height)="-/);
    }
  });

  it('puts a handle on every opening sash and a tilt mark only on tilt-and-turn ones', () => {
    const svg = sketchSvg(config('triple', { sashes: ['turn', 'fixed', 'tiltTurn'] }));
    expect(count(svg, HANDLE)).toBe(2);
    expect(count(svg, TILT)).toBe(1);
    const fixed = sketchSvg(config('double', { sashes: ['fixed', 'fixed'] }));
    expect(count(fixed, HANDLE)).toBe(0);
  });

  it('moves the handle when the hinges move', () => {
    const left = sketchSvg(config('single', { hinge: 'left' }));
    const right = sketchSvg(config('single', { hinge: 'right' }));
    expect(left).not.toBe(right);
  });

  it('shows dimensions only when asked, in the given colour', () => {
    expect(sketchSvg(config())).not.toContain('<text');
    const svg = sketchSvg(config(), { dims: true, ink: '#555555', fontFamily: 'Roboto' });
    expect(svg).toContain('>1300</text>');
    expect(svg).toContain('>1400</text>');
    expect(svg).toContain('#555555');
    expect(svg).not.toContain('currentColor');
  });

  it('escapes options that end up in attributes', () => {
    expect(sketchSvg(config(), { dims: true, ink: '"><script>' })).not.toContain('<script>');
  });

  it.each(WINDOW_TYPE_IDS)('panels of %s cover their frames exactly', (type) => {
    const { frames, panels } = WINDOW_TYPES[type].layout({ type, width: 1801, height: 2003 });
    const area = (rects: { width: number; height: number }[]) =>
      rects.reduce((sum, r) => sum + r.width * r.height, 0);
    expect(area(panels)).toBeCloseTo(area(frames), 3);
    expect(panels.filter((p) => p.sash !== null)).toHaveLength(WINDOW_TYPES[type].sashes.length);
  });
});
