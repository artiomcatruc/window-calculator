import { describe, expect, it } from 'vitest';
import {
  calcPosition,
  type Opening,
  type PriceLineKey,
  type WindowConfig,
  type WindowTypeId,
} from '../src';
import cases from './fixtures/template-prices.json';
import { prices } from './helpers';

const TYPES: Record<string, WindowTypeId> = {
  s1: 'single',
  s2: 'double',
  s2t: 'doubleTransom',
  s3: 'triple',
  door: 'balconyDoor',
  block: 'balconyBlock',
};
const OPENINGS: Record<string, Opening> = { fix: 'fixed', turn: 'turn', tilt: 'tiltTurn' };

const toConfig = (c: (typeof cases)[number]): WindowConfig => ({
  type: TYPES[c.type]!,
  width: c.width,
  height: c.height,
  sashes: c.sashes.map((sash) => OPENINGS[sash]!),
  hinge: 'left',
  profileId: c.profile,
  glassId: c.glass,
  colorId: c.color,
  extras: c.extras,
  qty: c.qty,
  room: '',
});

/**
 * Lines still counted as in the template. The window itself is priced by parts now, so its
 * colour differs too; net and demount are counted as the client asked.
 */
const KEPT: string[] = ['fittings', 'sill', 'drain', 'slopes', 'mount'];
const kept = <T extends readonly [string, unknown]>(lines: T[]) =>
  lines.filter(([key]) => KEPT.includes(key));

describe('same prices as the original template, line by line', () => {
  it('covers all six products', () => {
    expect(new Set(cases.map((c) => c.type)).size).toBe(6);
  });

  it.each(cases.map((c, i) => [`#${i} ${c.type} ${c.width}×${c.height}`, c] as const))(
    '%s',
    (_, c) => {
      const result = calcPosition(toConfig(c), prices);
      // The template keeps fractions of a leu, the core rounds each line to a whole leu.
      const expected = c.lines.map(
        ([key, amount]) =>
          [key as PriceLineKey, Math.round(Number(Number(amount).toFixed(6))) * 100] as const,
      );
      const actual = result.lines.map((line) => [line.key, line.amount] as const);
      expect(kept(actual)).toEqual(kept(expected));
    },
  );
});
