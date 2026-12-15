import { formatDate, type Offer, positionSpec, profileColor, sketchSvg } from '@wc/core';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { band, clientBox, FONT, GREY, INK, pageFooter } from './pdf-document';
import { itemTitle, SHEET_NOTE, type SheetTable, workshopTables } from './workshop';

const WIDTHS: Record<SheetTable['key'], (string | number)[]> = {
  frames: ['auto', 'auto', '*'],
  parts: [12, '*', 'auto', '*'],
  extras: ['auto', '*'],
};

const table = (sheet: SheetTable): Content => ({
  stack: [
    { text: sheet.title, bold: true, margin: [0, 0, 0, 2] },
    {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: WIDTHS[sheet.key],
        body: [
          sheet.head.map((text) => ({ text, color: GREY, fontSize: 8 })),
          ...sheet.rows.map((row) => row.map((text) => ({ text }))),
        ],
      },
      layout: {
        hLineWidth: (i) => (i === 0 ? 0 : 0.6),
        hLineColor: (i) => (i === 1 ? '#aaaaaa' : '#e1e1e1'),
        vLineWidth: () => 0,
        paddingLeft: () => 3,
        paddingRight: () => 3,
        paddingTop: () => 2,
        paddingBottom: () => 2,
      },
    },
  ],
  margin: [0, 0, 0, 8],
});

/** Sizes for the workshop as an A4 page, without prices: a large sketch, the tables under it. */
export function workshopDocument(offer: Offer): TDocumentDefinitions {
  const items = offer.items.flatMap((item, i): Content[] => [
    {
      unbreakable: true,
      margin: [0, 6, 0, 8],
      stack: [
        { text: itemTitle(item.config, i), bold: true, fontSize: 11 },
        {
          text: positionSpec(item.config, offer.prices, 'ru'),
          fontSize: 8.5,
          color: GREY,
          margin: [0, 1, 0, 6],
        },
        {
          table: {
            widths: ['*'],
            body: [
              [
                {
                  svg: sketchSvg(item.config, {
                    dims: true,
                    chains: true,
                    numbers: true,
                    ink: INK,
                    fontFamily: FONT,
                    color: profileColor(item.config, offer.prices),
                  }),
                  fit: [500, 300],
                  alignment: 'center',
                  fillColor: '#f1f5f8',
                },
              ],
            ],
          },
          layout: {
            hLineWidth: () => 0,
            vLineWidth: () => 0,
            paddingTop: () => 8,
            paddingBottom: () => 8,
          },
        },
      ],
    },
    {
      fontSize: 9,
      margin: [0, 0, 0, 14],
      stack: workshopTables(item.config, offer.prices).map(table),
    },
  ]);

  return {
    info: { title: `Размеры ${offer.number}` },
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 44],
    defaultStyle: { font: FONT, fontSize: 10, color: INK, lineHeight: 1.15 },
    footer: pageFooter(offer.number),
    content: [
      { text: `Размеры для цеха · оферта ${offer.number}`, fontSize: 16, bold: true },
      { text: `от ${formatDate(offer.date)}`, color: GREY, fontSize: 9, margin: [0, 2, 0, 8] },
      band,
      clientBox(offer, 'ru'),
      { text: SHEET_NOTE, fontSize: 8.5, color: GREY, margin: [0, 0, 0, 6] },
      ...items,
    ],
  };
}
