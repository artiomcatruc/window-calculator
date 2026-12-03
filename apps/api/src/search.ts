import { normalizePhone } from '@wc/core';

/** Text a record is found by. Lower-cased here because SQLite cannot lower-case Cyrillic. */
export const searchText = (parts: string[], phone: string): string =>
  [...parts, phone, phone.replace(/\D/g, ''), normalizePhone(phone) ?? '']
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

/**
 * "069 123" finds "+373 69 123 456": phones are compared without the prefix and spaces.
 * Filtered here and not in SQL, where Prisma leaves % and _ as wildcards.
 */
export function searchFilter(query: string): (row: { search: string }) => boolean {
  const text = query.trim().toLowerCase();
  const variants = [text];
  if (/^[\d\s()+-]+$/.test(text)) {
    const digits = text.replace(/\D/g, '').replace(/^(00)?(373)?0?/, '');
    if (digits.length >= 3) variants.push(digits);
  }
  return (row) => variants.some((variant) => row.search.includes(variant));
}
