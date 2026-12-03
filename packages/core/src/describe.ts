import { DICTIONARIES } from './i18n';
import { type Lang, pickText } from './lang';
import { type Bani, formatBani, formatNumber } from './money';
import { findPriceItems, type PriceLine } from './pricing';
import { EXTRAS, type PriceList, TYPICAL_SIZE, type WindowConfig } from './schemas';
import { WINDOW_TYPES } from './window-types';

const NBSP = ' ';

export const formatMoney = (bani: Bani, lang: Lang): string =>
  formatBani(bani) + NBSP + DICTIONARIES[lang].currency;

export const positionTitle = (config: WindowConfig, lang: Lang): string => {
  const t = DICTIONARIES[lang];
  return `${t.types[config.type]}, ${config.width}×${config.height}${NBSP}${t.mm}`;
};

/** Extras that were chosen and make sense for this product (a door has no sill). */
export const activeExtras = (config: WindowConfig) =>
  EXTRAS.filter((extra) => {
    if (!config.extras[extra]) return false;
    if (extra === 'sill' || extra === 'drain') return WINDOW_TYPES[config.type].sillWidth !== null;
    if (extra === 'net') return config.sashes.some((sash) => sash !== 'fixed');
    return true;
  });

export function positionSpec(config: WindowConfig, prices: PriceList, lang: Lang): string {
  const t = DICTIONARIES[lang];
  const { profile, glass, color } = findPriceItems(config, prices);
  const isBlock = config.type === 'balconyBlock';
  const sashes = config.sashes
    .map((opening, i) =>
      isBlock && WINDOW_TYPES[config.type].sashes[i]?.role === 'door'
        ? `${t.spec.door} ${t.openings[opening]}`
        : t.openings[opening],
    )
    .join(' / ');
  const included = activeExtras(config).map((extra) => t.extras[extra].toLowerCase());

  const parts = [
    `${[profile, glass, color].map((item) => pickText(item.name, lang)).join('; ')}.`,
    `${t.spec.sashes}: ${sashes}.`,
  ];
  if (included.length > 0) parts.push(`${t.spec.included}: ${included.join(', ')}.`);
  if (config.room) parts.push(`${t.spec.room}: ${config.room}.`);
  return parts.join(' ');
}

/** "1,82 м² × 1 750", "2 шт.", "+20%" */
export function lineDetails(line: PriceLine, lang: Lang): string {
  const unit = DICTIONARIES[lang].units[line.unit];
  if (line.unit === 'percent') {
    return `+${formatNumber(line.qty, Number.isInteger(line.qty) ? 0 : 1)}%`;
  }
  const qty = `${formatNumber(line.qty, line.unit === 'pcs' ? 0 : 2)}${NBSP}${unit}`;
  return line.rate === null ? qty : `${qty} × ${formatBani(line.rate)}`;
}

export type SizeWarning = 'width' | 'height';

export const sizeWarnings = (config: Pick<WindowConfig, 'width' | 'height'>): SizeWarning[] =>
  (['width', 'height'] as const).filter(
    (side) => config[side] < TYPICAL_SIZE[side].min || config[side] > TYPICAL_SIZE[side].max,
  );
