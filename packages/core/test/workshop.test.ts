import { describe, expect, it } from 'vitest';
import { workshopSizes } from '../src';
import { config } from './helpers';

describe('sizes for the workshop', () => {
  it('lists the frame, the transom impost, the door leaf with its bar and the threshold', () => {
    const door = config('doorTransom', {
      width: 1000,
      height: 2500,
      transomHeight: 500,
      bottomHeight: 800,
      doorBottom: 'sandwich',
      sashes: ['turn'],
      hinge: 'left',
    });
    const { frames, parts } = workshopSizes(door);
    expect(frames).toEqual([
      {
        x: 0,
        y: 0,
        width: 1000,
        height: 2500,
        door: true,
        imposts: [{ dir: 'h', length: 1000, at: 500 }],
        threshold: 1000,
      },
    ]);
    expect(
      parts.map(({ width, height, opening, door, bars }) => [width, height, opening, door, bars]),
    ).toEqual([
      [1000, 500, 'fixed', false, []],
      [1000, 2000, 'turn', true, [{ dir: 'h', length: 1000, at: 1200 }]],
    ]);
    expect(parts[1]!.fills.map(({ kind, width, height }) => [kind, width, height])).toEqual([
      ['glass', 1000, 1200],
      ['sandwich', 1000, 800],
    ]);
  });

  it('gives whole millimetres that add up to the width', () => {
    const { frames, parts } = workshopSizes(config('triple', { width: 2000 }));
    expect(parts.map((part) => part.width)).toEqual([667, 666, 667]);
    expect(frames[0]!.imposts.map((impost) => impost.at)).toEqual([667, 1333]);
  });
});
