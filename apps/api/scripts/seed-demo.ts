import {
  type Client,
  createConfig,
  createItem,
  DEFAULT_PRICES,
  newId,
  type Offer,
  type OfferStatus,
  offerTotals,
  type WindowConfig,
  type WindowTypeId,
} from '@wc/core';
import { buildApp } from '../src/app';
import { createDb, prepareDb } from '../src/db';

/** Invented clients and offers, to look at the app with something in it. */
const ORIGIN = 'http://demo.local';
const db = createDb();
await prepareDb(db);

if ((await db.client.count()) > 0) {
  console.log('В базе уже есть клиенты, демо-данные не добавлены.');
  process.exit(0);
}

const app = await buildApp({ db, allowedOrigins: [ORIGIN] });
async function call<T>(method: 'POST' | 'PATCH', url: string, payload: object): Promise<T> {
  const res = await app.inject({
    method,
    url: `/api/v1${url}`,
    payload,
    headers: { origin: ORIGIN },
  });
  if (res.statusCode >= 300) throw new Error(`${url}: ${res.body}`);
  return res.json<T>();
}

const position = (type: WindowTypeId, patch: Partial<WindowConfig> = {}): WindowConfig => ({
  ...createConfig(type, DEFAULT_PRICES),
  ...patch,
});

const addClient = (name: string, phone: string, address: string, note = '', lang = 'ru') =>
  call<Client>('POST', '/clients', { name, phone, address, note, lang });

async function addOffer(
  client: Client,
  configs: WindowConfig[],
  discountPct: number,
  status: OfferStatus,
) {
  const items = configs.map((config) => ({ id: newId(), config }));
  const { total } = offerTotals(
    items.map(({ id, config }) => createItem(id, config, DEFAULT_PRICES)),
    discountPct,
  );
  const offer = await call<Offer>('POST', '/offers', {
    clientId: client.id,
    lang: client.lang,
    discountPct,
    items,
    expectedTotal: total,
  });
  if (status !== 'draft') await call('PATCH', `/offers/${offer.id}`, { status });
}

const first = await addClient('Тестовый клиент 1', '060 000 001', 'ул. Примерная, 1', '3 этаж');
const second = await addClient('Client de test 2', '060 000 002', 'str. Exemplu, 2', '', 'ro');
const third = await addClient(
  'Тестовый клиент 3',
  '060 000 003',
  'ул. Образцовая, 3',
  'Замер в субботу',
);
await addClient('Тестовый клиент 4', '', 'с. Пробное');

await addOffer(
  first,
  [
    position('double', { room: 'Кухня' }),
    position('triple', { room: 'Зал', profileId: 'p82', glassId: 'g3', qty: 2 }),
    position('balconyBlock', { extras: { ...position('single').extras, slopes: true } }),
  ],
  10,
  'accepted',
);
await addOffer(
  second,
  [position('doubleTransom', { colorId: 'c1' }), position('single')],
  0,
  'sent',
);
await addOffer(third, [position('balconyDoor', { hinge: 'right' })], 20, 'draft');

await app.close();
await db.$disconnect();
console.log('Демо-данные добавлены: 4 клиента и 3 оферты.');
