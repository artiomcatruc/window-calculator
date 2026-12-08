import type { Lang } from './lang';
import type { PriceLineKey, PriceUnit } from './pricing';
import type { DOOR_BOTTOMS, Extra, Hardware, OfferStatus, THRESHOLDS } from './schemas';
import type { Opening, SashRole, WindowTypeId } from './window-types';

export interface Dictionary {
  types: Record<WindowTypeId, string>;
  /** A product drawn in the constructor that has a door. */
  customDoor: string;
  openings: Record<Opening, string>;
  sashRoles: Record<SashRole, string>;
  extras: Record<Extra, string>;
  hardware: Record<Hardware, string>;
  lines: Record<PriceLineKey, string>;
  units: Record<PriceUnit, string>;
  statuses: Record<OfferStatus, string>;
  currency: string;
  mm: string;
  spec: {
    sashes: string;
    door: string;
    included: string;
    room: string;
    bottom: string;
    threshold: string;
  };
  doorBottoms: Record<(typeof DOOR_BOTTOMS)[number], string>;
  thresholds: Record<(typeof THRESHOLDS)[number], string>;
  doc: {
    title: string;
    from: string;
    validUntil: string;
    client: string;
    object: string;
    columns: {
      number: string;
      sketch: string;
      description: string;
      qty: string;
      price: string;
      sum: string;
    };
    subtotal: string;
    discount: string;
    total: string;
    contractor: string;
  };
  message: {
    hello: string;
    intro: (number: string, date: string) => string;
    discount: (percent: number) => string;
    total: (amount: string) => string;
    valid: (date: string) => string;
    attached: string;
  };
}

const ru: Dictionary = {
  types: {
    single: 'Одностворчатое окно',
    double: 'Двухстворчатое окно',
    doubleTransom: 'Двухстворчатое окно с фрамугой',
    triple: 'Трёхстворчатое окно',
    balconyDoor: 'Балконная дверь',
    balconyBlock: 'Балконный блок',
    door: 'Дверь одностворчатая',
    doubleDoor: 'Дверь двустворчатая',
    doorTransom: 'Дверь с фрамугой',
    doorSide: 'Дверь с боковой вставкой',
    custom: 'Окно',
  },
  customDoor: 'Дверь',
  openings: { fixed: 'глухая', turn: 'поворотная', tiltTurn: 'поворотно-откидная' },
  sashRoles: {
    sash: 'Створка',
    left: 'Левая',
    middle: 'Средняя',
    right: 'Правая',
    door: 'Дверь',
    window: 'Окно',
  },
  extras: {
    mount: 'Монтаж',
    demount: 'Демонтаж старого',
    sill: 'Подоконник',
    drain: 'Отлив',
    slopes: 'Откосы',
    net: 'Москитная сетка',
  },
  hardware: {
    turn: 'Поворотная створка',
    tiltTurn: 'Поворотно-откидная створка',
    door: 'Дверная часть',
  },
  lines: {
    base: 'Профиль и стеклопакет',
    frame: 'Рама',
    impost: 'Импост',
    sash: 'Створка',
    doorFrame: 'Рама двери',
    doorSash: 'Створка двери',
    threshold: 'Порог',
    bead: 'Штапик',
    glass: 'Стеклопакет',
    sandwich: 'Сэндвич-панель',
    fittings: 'Фурнитура',
    color: 'Цвет',
    mount: 'Монтаж',
    demount: 'Демонтаж',
    sill: 'Подоконник',
    drain: 'Отлив',
    slopes: 'Откосы',
    net: 'Москитная сетка',
    work: 'Работа',
  },
  units: { m2: 'м²', m: 'м', pcs: 'шт.', percent: '%' },
  statuses: { draft: 'Черновик', sent: 'Отправлена', accepted: 'Принята', declined: 'Отказ' },
  currency: 'лей',
  mm: 'мм',
  spec: {
    sashes: 'Створки',
    door: 'дверь',
    included: 'Включено',
    room: 'Помещение',
    bottom: 'Низ двери',
    threshold: 'Порог',
  },
  doorBottoms: { glass: 'стекло', sandwich: 'сэндвич-панель' },
  thresholds: { standard: 'обычный', aluminium: 'алюминиевый' },
  doc: {
    title: 'Коммерческое предложение №',
    from: 'от',
    validUntil: 'действительно до',
    client: 'Клиент',
    object: 'Объект',
    columns: {
      number: '№',
      sketch: 'Эскиз',
      description: 'Описание',
      qty: 'Кол-во',
      price: 'Цена',
      sum: 'Сумма',
    },
    subtotal: 'Сумма',
    discount: 'Скидка',
    total: 'Итого',
    contractor: 'Исполнитель',
  },
  message: {
    hello: 'Здравствуйте',
    intro: (number, date) => `Направляем коммерческое предложение № ${number} от ${date}:`,
    discount: (percent) => `Скидка ${percent}%`,
    total: (amount) => `Итого: ${amount}`,
    valid: (date) => `Предложение действительно до ${date}.`,
    attached: 'PDF во вложении.',
  },
};

const ro: Dictionary = {
  types: {
    single: 'Fereastră cu un canat',
    double: 'Fereastră cu două canaturi',
    doubleTransom: 'Fereastră cu două canaturi și supralumină',
    triple: 'Fereastră cu trei canaturi',
    balconyDoor: 'Ușă de balcon',
    balconyBlock: 'Bloc de balcon',
    door: 'Ușă cu un canat',
    doubleDoor: 'Ușă cu două canaturi',
    doorTransom: 'Ușă cu supralumină',
    doorSide: 'Ușă cu panou lateral',
    custom: 'Fereastră',
  },
  customDoor: 'Ușă',
  openings: { fixed: 'fix', turn: 'batant', tiltTurn: 'oscilobatant' },
  sashRoles: {
    sash: 'Canat',
    left: 'Stânga',
    middle: 'Mijloc',
    right: 'Dreapta',
    door: 'Ușă',
    window: 'Fereastră',
  },
  extras: {
    mount: 'Montaj',
    demount: 'Demontarea ferestrei vechi',
    sill: 'Pervaz',
    drain: 'Glaf exterior',
    slopes: 'Șpaleți',
    net: 'Plasă contra țânțarilor',
  },
  hardware: { turn: 'Canat batant', tiltTurn: 'Canat oscilobatant', door: 'Ușă' },
  lines: {
    base: 'Profil și geam termopan',
    frame: 'Toc',
    impost: 'Montant',
    sash: 'Canat',
    doorFrame: 'Toc ușă',
    doorSash: 'Canat ușă',
    threshold: 'Prag',
    bead: 'Baghetă',
    glass: 'Geam termopan',
    sandwich: 'Panou sandwich',
    fittings: 'Feronerie',
    color: 'Culoare',
    mount: 'Montaj',
    demount: 'Demontare',
    sill: 'Pervaz',
    drain: 'Glaf exterior',
    slopes: 'Șpaleți',
    net: 'Plasă contra țânțarilor',
    work: 'Lucrare',
  },
  units: { m2: 'm²', m: 'm', pcs: 'buc.', percent: '%' },
  statuses: { draft: 'Ciornă', sent: 'Trimisă', accepted: 'Acceptată', declined: 'Refuzată' },
  currency: 'lei',
  mm: 'mm',
  spec: {
    sashes: 'Canaturi',
    door: 'ușă',
    included: 'Inclus',
    room: 'Încăpere',
    bottom: 'Partea de jos a ușii',
    threshold: 'Prag',
  },
  doorBottoms: { glass: 'sticlă', sandwich: 'panou sandwich' },
  thresholds: { standard: 'obișnuit', aluminium: 'din aluminiu' },
  doc: {
    title: 'Ofertă comercială nr.',
    from: 'din',
    validUntil: 'valabilă până la',
    client: 'Client',
    object: 'Obiect',
    columns: {
      number: 'Nr.',
      sketch: 'Schiță',
      description: 'Descriere',
      qty: 'Cant.',
      price: 'Preț',
      sum: 'Sumă',
    },
    subtotal: 'Sumă',
    discount: 'Reducere',
    total: 'Total',
    contractor: 'Executant',
  },
  message: {
    hello: 'Bună ziua',
    intro: (number, date) => `Vă trimitem oferta comercială nr. ${number} din ${date}:`,
    discount: (percent) => `Reducere ${percent}%`,
    total: (amount) => `Total: ${amount}`,
    valid: (date) => `Oferta este valabilă până la ${date}.`,
    attached: 'PDF-ul este atașat.',
  },
};

export const DICTIONARIES: Record<Lang, Dictionary> = { ru, ro };
