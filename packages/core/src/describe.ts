import { DICTIONARIES } from './i18n';
import { type Lang, pickText } from './lang';
import { type Bani, formatBani, formatNumber } from './money';
import { activeExtras, builtinRow, chosenWorks, findPriceItems, type PriceLine } from './pricing';
import { type PriceList, TYPICAL_SIZE, type WindowConfig } from './schemas';
import { hasDoor, layoutOf, WINDOW_TYPES } from './window-types';

const NBSP = ' ';

export const formatMoney = (bani: Bani, lang: Lang): string =>
  formatBani(bani) + NBSP + DICTIONARIES[lang].currency;

export const positionTitle = (config: WindowConfig, lang: Lang): string => {
  const t = DICTIONARIES[lang];
  const name = config.type === 'custom' && hasDoor(config) ? t.customDoor : t.types[config.type];
  return `${name}, ${config.width}×${config.height}${NBSP}${t.mm}`;
};

/** "Сборка" → "сборка", but "ПВХ" and "Доставка в Бельцы" keep their capitals where needed. */
const lowerFirst = (text: string) =>
  /^\p{Lu}\p{Ll}/u.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;

/** "глухая / поворотно-откидная"; a drawn product names every part from the left. */
export function sashesText(config: WindowConfig, lang: Lang): string {
  const t = DICTIONARIES[lang];
  const isBlock = config.type === 'balconyBlock';
  return (
    config.type === 'custom'
      ? layoutOf(config).panels.map((p) =>
          p.door ? `${t.spec.door} ${t.openings[p.opening]}` : t.openings[p.opening],
        )
      : config.sashes.map((opening, i) =>
          isBlock && WINDOW_TYPES[config.type].sashes[i]?.role === 'door'
            ? `${t.spec.door} ${t.openings[opening]}`
            : t.openings[opening],
        )
  ).join(' / ');
}

export function positionSpec(config: WindowConfig, prices: PriceList, lang: Lang): string {
  const t = DICTIONARIES[lang];
  const { profile, glass, color } = findPriceItems(config, prices);
  const sashes = sashesText(config, lang);
  const included = [
    ...activeExtras(config).map((extra) =>
      lowerFirst(pickText(builtinRow(prices, extra).name, lang)),
    ),
    ...chosenWorks(config, prices).map((work) => lowerFirst(pickText(work.name, lang))),
  ];

  const parts = [
    `${[profile, glass, color].map((item) => pickText(item.name, lang)).join('; ')}.`,
    `${t.spec.sashes}: ${sashes}.`,
  ];
  if (WINDOW_TYPES[config.type].parts.includes('bottomHeight')) {
    parts.push(`${t.spec.bottom}: ${t.doorBottoms[config.doorBottom ?? 'glass']}.`);
  }
  if (hasDoor(config)) {
    parts.push(`${t.spec.threshold}: ${t.thresholds[config.threshold ?? 'standard']}.`);
  }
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
