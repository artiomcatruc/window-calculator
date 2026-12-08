import { describe, expect, it } from 'vitest';
import {
  calcPosition,
  type Cell,
  designProblems,
  plainCell,
  removeSection,
  setCell,
  setSectionSize,
  splitCell,
  toCustom,
  WINDOW_TYPE_IDS,
  WINDOW_TYPES,
} from '../src';
import { config, NO_EXTRAS, prices } from './helpers';

const lines = (c: Parameters<typeof calcPosition>[0]) =>
  calcPosition(c, prices).lines.map((l) => [l.key, l.qty, l.amount]);

describe('constructor', () => {
  it('draws a door with a transom and a sandwich bottom that costs as the ready one', () => {
    let design: Cell = plainCell();
    design = splitCell(design, [], 'rows'); // transom over the door
    design = setSectionSize(design, [0], 500);
    design = setCell(design, [1], { opening: 'turn', door: true });
    design = splitCell(design, [1], 'rows'); // a bar inside the leaf
    design = setSectionSize(design, [1, 1], 800);
    design = setCell(design, [1, 1], { fill: 'sandwich' });

    const size = { width: 1000, height: 2500, extras: NO_EXTRAS, threshold: 'aluminium' } as const;
    const drawn = config('custom', { ...size, design });
    const ready = config('doorTransom', { ...size, sashes: ['turn'], doorBottom: 'sandwich' });
    expect(designProblems(design, 1000, 2500)).toEqual([]);
    expect(lines(drawn)).toEqual(lines(ready));
  });

  it.each(WINDOW_TYPE_IDS.filter((type) => WINDOW_TYPES[type].design && type !== 'custom'))(
    'keeps the price of %s taken into the constructor',
    (type) => {
      const ready = config(type, { colorId: 'c1' });
      expect(lines(toCustom(ready))).toEqual(lines(ready));
    },
  );

  it('says when the sections do not add up and when one is too small', () => {
    let design = splitCell(plainCell(), [], 'cols');
    design = setSectionSize(design, [0], 600);
    design = setSectionSize(design, [1], 600);
    expect(designProblems(design, 1300, 1400)).toEqual([
      'Колонки: 600 + 600 = 1200 мм, а ширина 1300 мм. Оставьте один размер пустым — он займёт остаток',
    ]);
    design = setSectionSize(design, [1], null);
    expect(designProblems(design, 650, 1400)).toEqual(['Секция меньше 100 мм — проверьте размеры']);
    expect(removeSection(design, [1])).toEqual(plainCell());
  });
});
