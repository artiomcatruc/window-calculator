import { describe, expect, it } from 'vitest';
import {
  addDays,
  calcPosition,
  createItem,
  DICTIONARIES,
  formatBani,
  formatDate,
  formatMoney,
  formatNumber,
  lei,
  lineDetails,
  normalizePhone,
  offerMessage,
  offerTotals,
  positionSpec,
  positionTitle,
  sizeWarnings,
  todayInChisinau,
  whatsappLink,
} from '../src';
import { config, copyPrices, NO_EXTRAS, prices } from './helpers';

const plain = (text: string) => text.replaceAll(' ', ' ');

describe('money', () => {
  it('formats lei with spaces and shows bani only when there are any', () => {
    expect(plain(formatBani(lei(1234567)))).toBe('1 234 567');
    expect(plain(formatBani(lei(6119.5)))).toBe('6 119,50');
    expect(plain(formatBani(lei(-120)))).toBe('−120');
    expect(formatNumber(-0.001)).toBe('0');
    expect(plain(formatMoney(lei(999), 'ru'))).toBe('999 лей');
    expect(plain(formatMoney(lei(1000), 'ro'))).toBe('1 000 lei');
  });
});

describe('dictionaries', () => {
  const shape = (value: unknown): unknown =>
    value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key, shape(child)]))
      : typeof value;

  it('have the same keys and no empty texts', () => {
    expect(shape(DICTIONARIES.ro)).toEqual(shape(DICTIONARIES.ru));
    const empty = (value: unknown): boolean =>
      value === '' ||
      (typeof value === 'object' && value !== null && Object.values(value).some(empty));
    expect(empty(DICTIONARIES)).toBe(false);
  });

  it('use Romanian letters with a comma below, not the old cedilla ones', () => {
    expect(JSON.stringify(DICTIONARIES.ro)).not.toMatch(/[şţŞŢ]/);
  });
});

describe('position text', () => {
  it('is written in the language of the offer', () => {
    const c = config('double', { room: 'Кухня' });
    expect(plain(positionTitle(c, 'ru'))).toBe('Двухстворчатое окно, 1300×1400 мм');
    expect(positionSpec(c, prices, 'ru')).toBe(
      'Классик 70; 2-камерный, 32 мм; Белый. Створки: глухая / поворотно-откидная. Включено: монтаж, подоконник, отлив, москитная сетка. Помещение: Кухня.',
    );
    expect(plain(positionTitle(c, 'ro'))).toBe('Fereastră cu două canaturi, 1300×1400 mm');
    expect(positionSpec({ ...c, extras: NO_EXTRAS, room: '' }, prices, 'ro')).toBe(
      'Clasic 70; Cu două camere, 32 mm; Alb. Canaturi: fix / oscilobatant.',
    );
  });

  it('lists chosen own rows among the included, keeping capitals of abbreviations', () => {
    const next = copyPrices();
    next.works!.push({
      id: 'w3',
      name: { ru: 'ПВХ откосы', ro: '' },
      unit: 'm',
      price: 0,
      active: true,
    });
    const c = config('double', { extras: { ...NO_EXTRAS, mount: true }, works: ['w3', 'w1'] });
    expect(positionSpec(c, next, 'ru')).toContain('Включено: монтаж, сборка, ПВХ откосы.');
    expect(positionSpec(c, next, 'ro')).toContain('Inclus: montaj, asamblare, ПВХ откосы.');
  });

  it('falls back to Russian when a Romanian name is empty', () => {
    const next = copyPrices();
    next.profiles.find((p) => p.id === 'p70')!.name.ro = '';
    expect(positionSpec(config(), next, 'ro')).toContain('Классик 70');
  });

  it('never promises an extra that is not in the price', () => {
    const door = positionSpec(config('balconyDoor'), prices, 'ru');
    expect(door).not.toMatch(/подоконник|отлив/);
    expect(
      positionSpec(config('double', { sashes: ['fixed', 'fixed'] }), prices, 'ru'),
    ).not.toMatch(/сетка/);
  });

  it('names the door in a balcony block', () => {
    expect(positionSpec(config('balconyBlock'), prices, 'ru')).toContain(
      'Створки: дверь поворотно-откидная / глухая.',
    );
  });

  it('explains each price line', () => {
    const { lines } = calcPosition(config('double', { colorId: 'c1' }), prices);
    const details = (key: string) =>
      plain(
        lineDetails(
          lines.find((line) => line.key === key)!,
          'ru',
        ),
      );
    expect(details('frame')).toBe('5,40 м × 140');
    expect(details('glass')).toBe('1,82 м² × 620');
    expect(details('fittings')).toBe('1 шт.');
    expect(details('color')).toBe('+20%');
    expect(details('sill')).toBe('1,40 м × 420');
  });

  it('asks to check unusual sizes', () => {
    expect(sizeWarnings({ width: 1300, height: 1400 })).toEqual([]);
    expect(sizeWarnings({ width: 350, height: 2800 })).toEqual(['width', 'height']);
  });
});

describe('dates', () => {
  it('adds days across months, leap years and clock changes', () => {
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(formatDate('2026-12-03')).toBe('03.12.2026');
  });

  it('uses the date in Moldova', () => {
    expect(todayInChisinau(new Date('2026-12-03T22:30:00Z'))).toBe('2026-12-04');
    expect(todayInChisinau(new Date('2026-12-03T12:00:00Z'))).toBe('2026-12-03');
  });
});

describe('normalizePhone', () => {
  it.each([
    ['069123456', '37369123456'],
    ['069 12-34-56', '37369123456'],
    ['69123456', '37369123456'],
    ['+373 69 123 456', '37369123456'],
    ['+373 (0) 69 123 456', '37369123456'],
    ['37369123456', '37369123456'],
    ['00373 69 123456', '37369123456'],
    ['+40 721 234 567', '40721234567'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizePhone(raw)).toBe(expected);
  });

  it.each(['', 'нет телефона', '12345', '0721234567', '+373 69 12', '+0 123 456 789'])(
    'refuses "%s"',
    (raw) => {
      expect(normalizePhone(raw)).toBeNull();
      expect(whatsappLink(raw, 'x')).toBeNull();
    },
  );
});

describe('offerMessage', () => {
  const items = [createItem('a', config('double', { qty: 2 }), prices)];
  const offer = {
    number: '2026-001',
    date: '2026-12-03',
    validDays: 14,
    clientName: 'Тест Клиент',
    items,
    discountPct: 10,
    totals: offerTotals(items, 10),
  };

  it('is ready to send in Russian', () => {
    expect(plain(offerMessage(offer, 'ru'))).toBe(
      [
        'Здравствуйте, Тест Клиент!',
        '',
        'Направляем коммерческое предложение № 2026-001 от 03.12.2026:',
        '1. Двухстворчатое окно, 1300×1400 мм — 2 шт. — 11 718 лей',
        'Скидка 10%',
        'Итого: 10 546 лей',
        '',
        'Предложение действительно до 17.12.2026. PDF во вложении.',
      ].join('\n'),
    );
  });

  it('is ready to send in Romanian, without a discount line when there is none', () => {
    const text = plain(
      offerMessage({ ...offer, discountPct: 0, totals: offerTotals(items, 0) }, 'ro'),
    );
    expect(text).toContain('Vă trimitem oferta comercială nr. 2026-001 din 03.12.2026:');
    expect(text).toContain('Total: 11 718 lei');
    expect(text).not.toContain('Reducere');
  });

  it('survives the link', () => {
    const text = offerMessage(offer, 'ru');
    const url = new URL(whatsappLink('069123456', text)!);
    expect(url.origin + url.pathname).toBe('https://wa.me/37369123456');
    expect(url.searchParams.get('text')).toBe(text);
  });
});
