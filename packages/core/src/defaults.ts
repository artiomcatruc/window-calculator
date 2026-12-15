import { lei } from './money';
import type { PriceList, WindowConfig } from './schemas';
import { plainCell } from './design';
import { WINDOW_TYPES, type WindowTypeId } from './window-types';

/** Test prices for a fresh installation. The real ones are entered in the price list. */
export const DEFAULT_PRICES: PriceList = {
  profiles: [
    {
      id: 'p60',
      name: { ru: 'Стандарт 60', ro: 'Standard 60' },
      note: { ru: '3 камеры, 60 мм', ro: '3 camere, 60 mm' },
      frame: lei(110),
      sash: lei(130),
      doorFrame: lei(150),
      doorSash: lei(170),
      bead: lei(20),
      threshold: lei(150),
      aluminiumThreshold: lei(300),
      sandwich: lei(450),
      active: true,
    },
    {
      id: 'p70',
      name: { ru: 'Классик 70', ro: 'Clasic 70' },
      note: { ru: '5 камер, 70 мм', ro: '5 camere, 70 mm' },
      frame: lei(140),
      sash: lei(160),
      doorFrame: lei(180),
      doorSash: lei(200),
      bead: lei(25),
      threshold: lei(180),
      aluminiumThreshold: lei(300),
      sandwich: lei(450),
      active: true,
    },
    {
      id: 'p72',
      name: { ru: 'Комфорт 72', ro: 'Confort 72' },
      note: { ru: '5 камер, 72 мм, усиленный', ro: '5 camere, 72 mm, ranforsat' },
      frame: lei(160),
      sash: lei(180),
      doorFrame: lei(200),
      doorSash: lei(220),
      bead: lei(25),
      threshold: lei(200),
      aluminiumThreshold: lei(300),
      sandwich: lei(450),
      active: true,
    },
    {
      id: 'p82',
      name: { ru: 'Премиум 82', ro: 'Premium 82' },
      note: { ru: '6 камер, 82 мм', ro: '6 camere, 82 mm' },
      frame: lei(200),
      sash: lei(230),
      doorFrame: lei(250),
      doorSash: lei(280),
      bead: lei(30),
      threshold: lei(250),
      aluminiumThreshold: lei(300),
      sandwich: lei(450),
      active: true,
    },
    {
      id: 'p82e',
      name: { ru: 'Эксклюзив 82', ro: 'Exclusiv 82' },
      note: { ru: '6 камер, 82 мм, дизайн', ro: '6 camere, 82 mm, design' },
      frame: lei(240),
      sash: lei(270),
      doorFrame: lei(290),
      doorSash: lei(320),
      bead: lei(35),
      threshold: lei(290),
      aluminiumThreshold: lei(300),
      sandwich: lei(450),
      active: true,
    },
  ],
  glass: [
    {
      id: 'g1',
      name: { ru: '1-камерный, 24 мм', ro: 'Cu o cameră, 24 mm' },
      pricePerM2: lei(500),
      active: true,
    },
    {
      id: 'g2',
      name: { ru: '2-камерный, 32 мм', ro: 'Cu două camere, 32 mm' },
      pricePerM2: lei(620),
      active: true,
    },
    {
      id: 'g3',
      name: { ru: '2-камерный, энергосберегающий', ro: 'Cu două camere, low-e' },
      pricePerM2: lei(800),
      active: true,
    },
    {
      id: 'g4',
      name: { ru: '2-камерный, мультифункциональный', ro: 'Cu două camere, multifuncțional' },
      pricePerM2: lei(950),
      active: true,
    },
  ],
  colors: [
    { id: 'c0', name: { ru: 'Белый', ro: 'Alb' }, percent: 0, hex: '#ffffff', active: true },
    {
      id: 'c1',
      name: { ru: 'Ламинация с одной стороны', ro: 'Laminare pe o parte' },
      percent: 20,
      hex: '#b9874f',
      active: true,
    },
    {
      id: 'c2',
      name: { ru: 'Ламинация с двух сторон', ro: 'Laminare pe ambele părți' },
      percent: 35,
      hex: '#7a5230',
      active: true,
    },
  ],
  hardware: { turn: lei(650), tiltTurn: lei(950), door: lei(1900) },
  extras: {
    mount: lei(420),
    demount: lei(250),
    sill: lei(420),
    drain: lei(180),
    slopes: lei(320),
    net: lei(400),
  },
  works: [
    {
      id: 'w1',
      name: { ru: 'Сборка', ro: 'Asamblare' },
      unit: 'pcs',
      price: lei(150),
      active: true,
    },
    {
      id: 'w2',
      name: { ru: 'Работа', ro: 'Manoperă' },
      unit: 'percent',
      price: 10_00, // 10 %, in hundredths
      active: true,
    },
  ],
  terms: {
    validDays: 14,
    note: {
      ru: 'Цена включает доставку по городу.\nСрок изготовления 7–10 рабочих дней после предоплаты 50%.',
      ro: 'Prețul include livrarea în oraș.\nTermenul de fabricare: 7–10 zile lucrătoare după avansul de 50%.',
    },
  },
};

const firstActive = (items: readonly { id: string; active: boolean }[], preferred: string) =>
  (
    items.find((item) => item.active && item.id === preferred) ??
    items.find((item) => item.active) ??
    items[0]
  )?.id ?? preferred;

/** A new position of the given type with its usual size. */
export function createConfig(type: WindowTypeId, prices: PriceList): WindowConfig {
  const { width, height, sashes } = WINDOW_TYPES[type].defaults;
  return {
    type,
    width,
    height,
    sashes: [...sashes],
    hinge: 'left',
    profileId: firstActive(prices.profiles, 'p70'),
    glassId: firstActive(prices.glass, 'g2'),
    colorId: firstActive(prices.colors, 'c0'),
    // A row switched off in the price list is not chosen for a new position.
    extras: {
      mount: prices.rows?.mount?.active ?? true,
      demount: false,
      sill: prices.rows?.sill?.active ?? true,
      drain: prices.rows?.drain?.active ?? true,
      slopes: false,
      net: prices.rows?.net?.active ?? true,
    },
    works: [],
    ...(type === 'custom' && { design: plainCell() }),
    qty: 1,
    room: '',
  };
}

/**
 * Another product type: takes its size and sashes, keeps the profile, glass, colour and extras.
 * Sizes of parts entered by hand are dropped.
 */
export function changeType(config: WindowConfig, type: WindowTypeId): WindowConfig {
  if (config.type === type) return config;
  const { width, height, sashes } = WINDOW_TYPES[type].defaults;
  const { doorWidth, transomHeight, sideWidth, bottomHeight, design, ...rest } = config;
  return {
    ...rest,
    type,
    width,
    height,
    sashes: [...sashes],
    ...(type === 'custom' && { design: plainCell() }),
  };
}

/**
 * The same product to go on with in the constructor, at the same size. The balcony block has
 * two frames, which the constructor does not draw: it starts from a plain frame.
 */
export function toCustom(config: WindowConfig): WindowConfig {
  if (config.type === 'custom') return config;
  const design = WINDOW_TYPES[config.type].design?.(config) ?? plainCell();
  const { doorWidth, transomHeight, sideWidth, bottomHeight, doorBottom, ...rest } = config;
  return { ...rest, type: 'custom', sashes: [], design };
}
