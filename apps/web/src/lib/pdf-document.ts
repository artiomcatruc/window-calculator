import {
  addDays,
  DICTIONARIES,
  formatDate,
  formatMoney,
  type Lang,
  type Offer,
  pickText,
  positionSpec,
  positionTitle,
  profileColor,
  sketchSvg,
} from '@wc/core';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';

export const INK = '#16191c';
export const GREY = '#555555';
export const BAND = '#0f3d5c';
export const FONT = 'Roboto';

/** The thick line under the title. */
export const band: Content = {
  canvas: [{ type: 'line', x1: 0, y1: 0, x2: 523, y2: 0, lineWidth: 2, lineColor: BAND }],
  margin: [0, 0, 0, 10],
};

/** The client, the phone and the address on a grey band. */
export function clientBox(offer: Offer, lang: Lang): Content {
  const t = DICTIONARIES[lang];
  const lines: Content[] = [
    {
      text: [
        { text: `${t.doc.client}: `, bold: true },
        [offer.client.name, offer.client.phone].filter(Boolean).join(' · '),
      ],
    },
  ];
  if (offer.client.address) {
    lines.push({ text: [{ text: `${t.doc.object}: `, bold: true }, offer.client.address] });
  }
  return {
    table: { widths: ['*'], body: [[{ stack: lines, fillColor: '#f1f5f8' }]] },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: () => 0,
      paddingLeft: () => 8,
      paddingRight: () => 8,
      paddingTop: () => 6,
      paddingBottom: () => 6,
    },
    margin: [0, 0, 0, 10],
  };
}

/** Page numbers at the bottom when there is more than one page. */
export const pageFooter =
  (number: string) =>
  (page: number, count: number): Content => ({
    text: count > 1 ? `${number} · ${page} / ${count}` : '',
    alignment: 'center',
    fontSize: 8,
    color: GREY,
    margin: [0, 14, 0, 0],
  });

/** The offer as an A4 page. No company name: only the number, the client and the conditions. */
export function offerDocument(offer: Offer, lang: Lang = offer.lang): TDocumentDefinitions {
  const t = DICTIONARIES[lang];
  const { terms } = offer.prices;
  const money = (bani: number) => formatMoney(bani, lang);
  const right = (text: string, extra: object = {}): Content => ({
    text,
    alignment: 'right',
    noWrap: true,
    ...extra,
  });
  const head = (text: string, alignment: 'left' | 'right' = 'left'): Content => ({
    text,
    alignment,
    noWrap: true,
    color: GREY,
    fontSize: 8.5,
  });

  const rows = offer.items.map((item, i): Content[] => [
    { text: String(i + 1) },
    {
      svg: sketchSvg(item.config, {
        dims: true,
        dimScale: 2,
        ink: GREY,
        fontFamily: FONT,
        lang,
        color: profileColor(item.config, offer.prices),
      }),
      fit: [82, 82],
    },
    [
      { text: positionTitle(item.config, lang), bold: true, margin: [0, 0, 0, 2] },
      { text: positionSpec(item.config, offer.prices, lang), fontSize: 9, color: INK },
    ],
    right(String(item.config.qty)),
    right(money(item.unitPrice)),
    right(money(item.total)),
  ]);

  const totals: Content[][] = [[{ text: t.doc.subtotal }, right(money(offer.subtotal))]];
  if (offer.discountPct > 0) {
    totals.push([
      { text: `${t.doc.discount} ${offer.discountPct}%` },
      right(`−${money(offer.discount)}`),
    ]);
  }
  totals.push([
    { text: t.doc.total, bold: true, fontSize: 13 },
    right(money(offer.total), { bold: true, fontSize: 13 }),
  ]);

  const note = pickText(terms.note, lang);

  return {
    info: { title: `${t.doc.title} ${offer.number}` },
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 44],
    defaultStyle: { font: FONT, fontSize: 10, color: INK, lineHeight: 1.15 },
    footer: pageFooter(offer.number),
    content: [
      { text: `${t.doc.title} ${offer.number}`, fontSize: 18, bold: true },
      {
        text: `${t.doc.from} ${formatDate(offer.date)} · ${t.doc.validUntil} ${formatDate(addDays(offer.date, terms.validDays))}`,
        color: GREY,
        fontSize: 9,
        margin: [0, 2, 0, 8],
      },
      band,
      clientBox(offer, lang),
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: [14, 86, '*', 'auto', 'auto', 'auto'],
          body: [
            [
              head(t.doc.columns.number),
              head(t.doc.columns.sketch),
              head(t.doc.columns.description),
              head(t.doc.columns.qty, 'right'),
              head(t.doc.columns.price, 'right'),
              head(t.doc.columns.sum, 'right'),
            ],
            ...rows,
          ],
        },
        layout: {
          hLineWidth: (i) => (i === 0 ? 0 : 0.6),
          hLineColor: (i) => (i === 1 ? '#aaaaaa' : '#e1e1e1'),
          vLineWidth: () => 0,
          paddingTop: () => 6,
          paddingBottom: () => 6,
        },
      },
      {
        columns: [
          { width: '*', text: '' },
          {
            width: 230,
            unbreakable: true,
            table: { widths: ['*', 'auto'], body: totals },
            layout: {
              hLineWidth: (i, node) => (i === node.table.body.length - 1 ? 1.2 : 0),
              hLineColor: () => BAND,
              vLineWidth: () => 0,
              paddingTop: () => 4,
              paddingBottom: () => 2,
            },
          },
        ],
        margin: [0, 10, 0, 0],
      },
      ...(note ? [{ text: note, fontSize: 9, margin: [0, 18, 0, 0] } satisfies Content] : []),
      {
        unbreakable: true,
        margin: [0, 44, 0, 0],
        columns: [t.doc.contractor, `${t.doc.client}: ${offer.client.name}`].map((label) => ({
          width: '*',
          stack: [
            {
              canvas: [
                {
                  type: 'line',
                  x1: 0,
                  y1: 0,
                  x2: 200,
                  y2: 0,
                  lineWidth: 0.6,
                  lineColor: '#999999',
                },
              ],
            },
            { text: label, fontSize: 9, color: GREY, margin: [0, 4, 0, 0] },
          ],
        })),
      } as Content,
    ],
  };
}

export const pdfFileName = (offer: Offer, lang: Lang = offer.lang) =>
  `${lang === 'ro' ? 'Oferta' : 'Оферта'} ${offer.number}.pdf`;
