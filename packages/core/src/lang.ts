export const LANGS = ['ru', 'ro'] as const;
export type Lang = (typeof LANGS)[number];

export interface LocalizedText {
  ru: string;
  ro: string;
}

/** Falls back to Russian when the Romanian text has not been filled in. */
export const pickText = (text: LocalizedText, lang: Lang): string =>
  text[lang].trim() === '' ? text.ru : text[lang];
