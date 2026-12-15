import {
  activeExtras,
  builtinRow,
  DICTIONARIES,
  type Extra,
  type Fill,
  formatDate,
  type Offer,
  pickText,
  type Piece,
  positionTitle,
  type PriceList,
  type Rect,
  sillLength,
  slopesLength,
  type WindowConfig,
  type WorkshopPart,
  workshopSizes,
} from '@wc/core';

const t = DICTIONARIES.ru;

export interface SheetTable {
  key: 'frames' | 'parts' | 'extras';
  title: string;
  head: string[];
  rows: string[][];
}

export const SHEET_NOTE =
  'Все размеры в мм, по эскизу: от края рамы до оси импоста, без вычета профиля. ' +
  'Номера частей – как на эскизе.';

/** "650 × 1400" that does not break across lines. */
const size = (rect: Pick<Rect, 'width' | 'height'>) => `${rect.width}\u00a0×\u00a0${rect.height}`;

/** "ось в 650 от левого края рамы" */
const where = (piece: Piece, of: string) =>
  `ось в ${piece.at} от ${piece.dir === 'v' ? 'левого края' : 'верха'} ${of}`;

const IMPOST = { v: 'Импост вертикальный', h: 'Импост горизонтальный' };
const BAR = { v: 'перекладина вертикальная', h: 'перекладина горизонтальная' };

function partName(part: WorkshopPart): string {
  if (part.opening === 'fixed') return 'Глухая часть';
  const hinge = part.hinge === 'left' ? 'слева' : 'справа';
  return `${part.door ? 'Дверная створка' : 'Створка'} ${t.openings[part.opening]}, петли ${hinge}`;
}

/** One fill the size of the part is named only; several get their sizes and the bars. */
function fillText(part: WorkshopPart): string {
  const fill = (f: Fill) => t.doorBottoms[f.kind];
  if (part.fills.length === 1) return fill(part.fills[0]!);
  return [
    ...part.fills.map((f) => `${fill(f)} ${size(f)}`),
    ...part.bars.map((bar) => `${BAR[bar.dir]} ${bar.length}, ${where(bar, 'створки')}`),
  ].join('; ');
}

/** Every size of one position, as tables for the screen and the PDF. */
export function workshopTables(config: WindowConfig, prices: PriceList): SheetTable[] {
  const { frames, parts } = workshopSizes(config);

  const frameRows: string[][] = [];
  for (const frame of frames) {
    const name = frames.length === 1 ? 'Рама' : frame.door ? 'Рама двери' : 'Рама окна';
    frameRows.push([name, size(frame), '']);
    for (const impost of frame.imposts) {
      frameRows.push([IMPOST[impost.dir], String(impost.length), where(impost, 'рамы')]);
    }
    if (frame.threshold > 0) {
      const kind = t.thresholds[config.threshold ?? 'standard'];
      frameRows.push([`Порог ${kind}`, String(frame.threshold), 'по ширине дверных створок']);
    }
  }

  const tables: SheetTable[] = [
    { key: 'frames', title: 'Рама и импосты', head: ['', 'мм', ''], rows: frameRows },
    {
      key: 'parts',
      title: 'Части',
      head: ['№', 'Часть', 'мм', 'Заполнение'],
      rows: parts.map((part, i) => [String(i + 1), partName(part), size(part), fillText(part)]),
    },
  ];

  const opening = parts.flatMap((part, i) =>
    part.opening === 'fixed' ? [] : [`№ ${i + 1}: ${size(part)}`],
  );
  const lengths: Partial<Record<Extra, string>> = {
    sill: String(sillLength(config)),
    drain: String(sillLength(config)),
    slopes: String(slopesLength(config)),
    net: opening.join(', '),
  };
  const extras = activeExtras(config).flatMap((extra) => {
    const value = lengths[extra];
    return value ? [[pickText(builtinRow(prices, extra).name, 'ru'), value]] : [];
  });
  if (extras.length > 0) {
    tables.push({ key: 'extras', title: 'Комплектация', head: ['', 'мм'], rows: extras });
  }
  return tables;
}

export const itemTitle = (config: WindowConfig, index: number) =>
  `${index + 1}. ${positionTitle(config, 'ru')} — ${config.qty} ${t.units.pcs}`;

/** The text sent with the PDF: what to make, and where. */
export function workshopMessage(offer: Offer): string {
  return [
    `Размеры для цеха: оферта ${offer.number} от ${formatDate(offer.date)}.`,
    ...offer.items.map((item, i) => itemTitle(item.config, i)),
    ...(offer.client.address ? [`Объект: ${offer.client.address}`] : []),
    'Эскизы и все размеры – в PDF.',
  ].join('\n');
}

export const workshopFileName = (offer: Offer) => `Размеры ${offer.number}.pdf`;
