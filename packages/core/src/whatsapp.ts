import { addDays, formatDate, type IsoDate } from './dates';
import { formatMoney, positionTitle } from './describe';
import { DICTIONARIES } from './i18n';
import type { Lang } from './lang';
import type { OfferItem, OfferTotals } from './offer';

const MOLDOVA = '373';
const MOLDOVA_LENGTH = 11;

/**
 * Digits for wa.me with the country code, or null if the number cannot be used.
 * Local Moldovan numbers (069…, 69…) get +373.
 */
export function normalizePhone(raw: string): string | null {
  const text = raw.trim();
  const digits = text.replace(/\D/g, '');
  let phone: string;
  if (text.startsWith('+')) phone = digits;
  else if (digits.startsWith('00')) phone = digits.slice(2);
  else if (digits.length === 9 && digits.startsWith('0')) phone = MOLDOVA + digits.slice(1);
  else if (digits.length === 8 && !digits.startsWith('0')) phone = MOLDOVA + digits;
  else if (digits.length >= MOLDOVA_LENGTH) phone = digits;
  else return null;

  // "+373 (0) 69 …": the trunk zero is not dialled after the country code
  if (phone.startsWith(`${MOLDOVA}0`)) phone = MOLDOVA + phone.slice(MOLDOVA.length + 1);
  if (phone.startsWith('0') || phone.length < 8 || phone.length > 15) return null;
  if (phone.startsWith(MOLDOVA) && phone.length !== MOLDOVA_LENGTH) return null;
  return phone;
}

/** A chat with the number, or with `null` WhatsApp asks whom to send the text to. */
export function whatsappLink(phone: string | null, text: string): string | null {
  const query = `?text=${encodeURIComponent(text)}`;
  if (phone === null) return `https://wa.me/${query}`;
  const digits = normalizePhone(phone);
  return digits ? `https://wa.me/${digits}${query}` : null;
}

export interface OfferMessage {
  number: string;
  date: IsoDate;
  validDays: number;
  clientName: string;
  items: readonly OfferItem[];
  discountPct: number;
  totals: OfferTotals;
}

export function offerMessage(offer: OfferMessage, lang: Lang): string {
  const t = DICTIONARIES[lang];
  const lines = [
    `${t.message.hello}${offer.clientName ? `, ${offer.clientName}` : ''}!`,
    '',
    t.message.intro(offer.number, formatDate(offer.date)),
    ...offer.items.map(
      (item, i) =>
        `${i + 1}. ${positionTitle(item.config, lang)} — ${item.config.qty} ${t.units.pcs} — ${formatMoney(item.total, lang)}`,
    ),
  ];
  if (offer.discountPct > 0) lines.push(t.message.discount(offer.discountPct));
  lines.push(
    t.message.total(formatMoney(offer.totals.total, lang)),
    '',
    `${t.message.valid(formatDate(addDays(offer.date, offer.validDays)))} ${t.message.attached}`,
  );
  return lines.join('\n');
}
