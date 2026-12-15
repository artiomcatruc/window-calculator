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
} from '@wc/core';
import { Sketch } from '@/components/sketch';

/** The same offer as in the PDF, for reading on the screen. */
export function OfferView({ offer, lang }: { offer: Offer; lang: Lang }) {
  const t = DICTIONARIES[lang];
  const { terms } = offer.prices;
  const money = (bani: number) => formatMoney(bani, lang);
  const note = pickText(terms.note, lang);
  return (
    <article lang={lang} className="rounded-xl border bg-card p-4 md:p-8">
      <header className="border-b-2 border-band pb-3">
        <h2 className="text-xl font-semibold md:text-2xl">
          {t.doc.title} {offer.number}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.doc.from} {formatDate(offer.date)} · {t.doc.validUntil}{' '}
          {formatDate(addDays(offer.date, terms.validDays))}
        </p>
      </header>
      <div className="my-4 rounded-lg bg-muted px-3 py-2 text-sm">
        <p>
          <b>{t.doc.client}:</b>{' '}
          {[offer.client.name, offer.client.phone].filter(Boolean).join(' · ')}
        </p>
        {offer.client.address && (
          <p>
            <b>{t.doc.object}:</b> {offer.client.address}
          </p>
        )}
      </div>
      <ul className="divide-y border-y">
        {offer.items.map((item, i) => (
          <li
            key={item.id}
            className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-1 py-4 sm:grid-cols-[6rem_minmax(0,1fr)_auto]"
          >
            <Sketch
              config={item.config}
              color={profileColor(item.config, offer.prices)}
              dims
              dimScale={2}
              className="size-18 sm:size-24"
            />
            <div>
              <p className="font-medium">
                {i + 1}. {positionTitle(item.config, lang)}
              </p>
              <p className="text-sm text-muted-foreground">
                {positionSpec(item.config, offer.prices, lang)}
              </p>
            </div>
            <p className="num col-start-2 sm:col-start-auto sm:text-right">
              <span className="font-semibold">{money(item.total)}</span>
              <span className="block text-sm text-muted-foreground">
                {item.config.qty} × {money(item.unitPrice)}
              </span>
            </p>
          </li>
        ))}
      </ul>
      <dl className="mt-4 ml-auto grid max-w-72 grid-cols-[1fr_auto] gap-y-1">
        <dt>{t.doc.subtotal}</dt>
        <dd className="num text-right">{money(offer.subtotal)}</dd>
        {offer.discountPct > 0 && (
          <>
            <dt>
              {t.doc.discount} {offer.discountPct}%
            </dt>
            <dd className="num text-right">−{money(offer.discount)}</dd>
          </>
        )}
        <dt className="border-t-2 border-band pt-2 text-lg font-semibold">{t.doc.total}</dt>
        <dd className="num border-t-2 border-band pt-2 text-right text-lg font-semibold">
          {money(offer.total)}
        </dd>
      </dl>
      {note && <p className="mt-6 text-sm whitespace-pre-line">{note}</p>}
    </article>
  );
}
