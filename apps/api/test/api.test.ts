import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  type ApiErrorBody,
  type Backup,
  type Client,
  DEFAULT_PRICES,
  type Offer,
  type OfferSummary,
  type PricesResponse,
} from '@wc/core';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  CLIENT,
  config,
  createTestApp,
  offerInput,
  ORIGIN,
  raisedPrices,
  totalOf,
} from './helpers';

const code = (body: unknown) => (body as ApiErrorBody).error.code;

describe('protection', () => {
  it.each([
    ['no origin', undefined],
    ['another site', 'https://evil.example'],
    ['opaque origin', 'null'],
    ['look-alike', `${ORIGIN}.evil.example`],
  ])('refuses a change with %s', async (_, origin) => {
    const { app, call } = await createTestApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      payload: CLIENT,
      headers: origin ? { origin } : {},
    });
    expect(res.statusCode).toBe(403);
    expect((await call<Client[]>('GET', '/clients')).body).toEqual([]);
  });

  it('keeps answers out of the cache and other sites', async () => {
    const { app } = await createTestApp();
    const res = await app.inject({ url: '/api/v1/clients', headers: { origin: ORIGIN } });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('answers with a readable error and without details of the server', async () => {
    const { app, call } = await createTestApp();
    expect(await call('GET', '/nothing')).toMatchObject({
      status: 404,
      body: { error: { code: 'not_found' } },
    });
    const broken = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      payload: '{"name":',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
    });
    expect(broken.statusCode).toBe(400);
    expect(broken.body).not.toMatch(/stack|node_modules/);
  });
});

describe('clients', () => {
  it('creates, changes and returns a client', async () => {
    const { call, addClient } = await createTestApp();
    const client = await addClient();
    expect(client).toMatchObject({ ...CLIENT, deletedAt: null, offersCount: 0 });
    const changed = await call<Client>('PUT', `/clients/${client.id}`, {
      ...CLIENT,
      name: 'Другое имя',
      lang: 'ro',
    });
    expect(changed.body).toMatchObject({ name: 'Другое имя', lang: 'ro' });
    expect((await call<Client>('GET', `/clients/${client.id}`)).body).toEqual(changed.body);
  });

  it('refuses a client without a name', async () => {
    const { call } = await createTestApp();
    const res = await call('POST', '/clients', { ...CLIENT, name: '  ' });
    expect([res.status, code(res.body)]).toEqual([400, 'validation']);
  });

  it.each([
    ['тЕсТ', 1],
    ['ТЕСТОВАЯ', 1],
    ['069123', 1],
    ['+373 69 123', 1],
    ['69 12-34', 1],
    ['никого', 0],
    ['%', 0],
  ])('search "%s" finds %d', async (q, found) => {
    const { call, addClient } = await createTestApp();
    await addClient();
    await addClient({ name: 'Ion', phone: '', address: 'Bălți' });
    const res = await call<Client[]>('GET', `/clients?q=${encodeURIComponent(q)}`);
    expect(res.body).toHaveLength(found);
  });

  it('moves a client to the trash and back', async () => {
    const { call, addClient } = await createTestApp();
    const { id } = await addClient();
    await call('DELETE', `/clients/${id}`);
    expect((await call<Client[]>('GET', '/clients')).body).toHaveLength(0);
    expect((await call<Client[]>('GET', '/clients?trash=1')).body).toHaveLength(1);
    await call('POST', `/clients/${id}/restore`);
    expect((await call<Client[]>('GET', '/clients')).body).toHaveLength(1);
  });

  it('answers 404 for an unknown client', async () => {
    const { call } = await createTestApp();
    for (const [method, url] of [
      ['GET', '/clients/x'],
      ['DELETE', '/clients/x'],
      ['POST', '/clients/x/restore'],
    ] as const) {
      expect((await call(method, url)).status).toBe(404);
    }
  });
});

describe('new offer', () => {
  it('is counted by the server and gets the next number', async () => {
    const { addClient, addOffer } = await createTestApp();
    const client = await addClient();
    const configs = [config('double', { qty: 2 }), config('balconyBlock')];
    const offer = await addOffer(client.id, { configs, discountPct: 20 });
    expect(offer).toMatchObject({
      number: '2026-001',
      date: '2026-12-03',
      status: 'draft',
      client: { name: CLIENT.name, phone: CLIENT.phone, address: CLIENT.address },
      itemsCount: 2,
      subtotal: totalOf(configs),
      total: totalOf(configs, 20),
    });
    expect(offer.prices).toEqual(DEFAULT_PRICES);
    expect((await addOffer(client.id)).number).toBe('2026-002');
  });

  it('uses the date in Moldova and starts numbers again in a new year', async () => {
    const { addClient, addOffer, clock } = await createTestApp();
    const { id } = await addClient();
    await addOffer(id);
    clock.now = new Date('2026-12-31T22:30:00Z');
    expect(await addOffer(id)).toMatchObject({ number: '2027-001', date: '2027-01-01' });
  });

  it('gives different numbers to offers saved at the same time', async () => {
    const { addClient, addOffer } = await createTestApp();
    const { id } = await addClient();
    const offers = await Promise.all([1, 2, 3, 4].map(() => addOffer(id)));
    expect(new Set(offers.map((offer) => offer.number)).size).toBe(4);
  });

  it('does not trust the total from the browser', async () => {
    const { call, addClient } = await createTestApp();
    const { id } = await addClient();
    const res = await call('POST', '/offers', { ...offerInput(id), expectedTotal: 100 });
    expect([res.status, code(res.body)]).toEqual([409, 'price_changed']);
    expect((await call<OfferSummary[]>('GET', '/offers')).body).toEqual([]);
  });

  it.each([
    ['no items', { items: [] }, 400, 'validation'],
    ['discount over 100', { discountPct: 101 }, 400, 'validation'],
    ['unknown client', { clientId: 'nobody' }, 404, 'not_found'],
    [
      'impossible size',
      { items: [{ id: 'a', config: { ...config(), width: 10 } }] },
      400,
      'validation',
    ],
    [
      'unknown profile',
      { items: [{ id: 'a', config: config('double', { profileId: 'x' }) }] },
      422,
      'unknown_price_item',
    ],
    [
      'a total that does not fit',
      { items: [{ id: 'a', config: config('triple', { width: 6000, height: 3500, qty: 999 }) }] },
      422,
      'too_expensive',
    ],
  ])('refuses %s', async (_, patch, status, errorCode) => {
    const { call, addClient } = await createTestApp();
    const { id } = await addClient();
    const res = await call('POST', '/offers', { ...offerInput(id), ...patch });
    expect([res.status, code(res.body)]).toEqual([status, errorCode]);
  });

  it('refuses a client from the trash', async () => {
    const { call, addClient } = await createTestApp();
    const { id } = await addClient();
    await call('DELETE', `/clients/${id}`);
    const res = await call('POST', '/offers', offerInput(id));
    expect([res.status, code(res.body)]).toEqual([409, 'client_deleted']);
  });
});

describe('saved offer', () => {
  const setup = async () => {
    const t = await createTestApp();
    const client = await t.addClient();
    const offer = await t.addOffer(client.id);
    await t.call('PUT', '/prices', raisedPrices());
    const put = (patch: object) =>
      t.call<Offer>('PUT', `/offers/${offer.id}`, {
        ...offerInput(client.id),
        reprice: false,
        ...patch,
      });
    return { ...t, client, offer, put };
  };

  it('does not change when the price list changes', async () => {
    const { call, offer } = await setup();
    expect((await call<Offer>('GET', `/offers/${offer.id}`)).body).toEqual(offer);
  });

  it('keeps its prices when edited, for changed and added positions too', async () => {
    const { put, client, offer } = await setup();
    const configs = [config('double', { width: 1500 }), config('single')];
    const { status, body } = await put(offerInput(client.id, { configs }));
    expect(status).toBe(200);
    expect(body.total).toBe(totalOf(configs));
    expect(body.prices).toEqual(DEFAULT_PRICES);
    expect([body.number, body.date]).toEqual([offer.number, offer.date]);
  });

  it('takes the new price list only on request and starts a new validity period', async () => {
    const { put, client, clock } = await setup();
    clock.now = new Date('2027-01-20T10:00:00Z');
    const prices = raisedPrices();
    const { body } = await put({ ...offerInput(client.id, { prices }), reprice: true });
    expect(body.total).toBe(totalOf([config()], 0, prices));
    expect(body).toMatchObject({ number: '2026-001', date: '2027-01-20', prices });
  });

  it('does not save when the screen showed another total', async () => {
    const { put, call, offer } = await setup();
    const res = await put({ expectedTotal: offer.total + 100 });
    expect(res.status).toBe(409);
    expect((await call<Offer>('GET', `/offers/${offer.id}`)).body).toEqual(offer);
  });

  it('keeps a price that the formula would count differently today', async () => {
    const { db, put, offer } = await setup();
    const items = offer.items.map((item) => ({ ...item, unitPrice: 500_000, total: 500_000 }));
    await db.offer.update({ where: { id: offer.id }, data: { items: items as never } });
    const { status, body } = await put({ expectedTotal: 500_000 });
    expect([status, body.total]).toEqual([200, 500_000]);
  });

  it('can be edited after its client went to the trash', async () => {
    const { call, put, client } = await setup();
    await call('DELETE', `/clients/${client.id}`);
    const { status, body } = await put({});
    expect([status, body.client.name]).toEqual([200, CLIENT.name]);
  });

  it('changes status and language without touching the money', async () => {
    const { call, offer } = await setup();
    const { body } = await call<Offer>('PATCH', `/offers/${offer.id}`, {
      status: 'sent',
      lang: 'ro',
    });
    expect(body).toEqual({ ...offer, status: 'sent', lang: 'ro' });
    expect((await call('PATCH', `/offers/${offer.id}`, { total: 1 })).status).toBe(400);
    expect((await call('PATCH', `/offers/${offer.id}`, { status: 'lost' })).status).toBe(400);
  });

  it('is copied as a new draft with today’s prices', async () => {
    const { call, offer } = await setup();
    await call('PATCH', `/offers/${offer.id}`, { status: 'accepted' });
    const { body } = await call<Offer>('POST', `/offers/${offer.id}/duplicate`);
    expect(body).toMatchObject({ number: '2026-002', status: 'draft', prices: raisedPrices() });
    expect(body.total).toBe(totalOf([config()], 0, raisedPrices()));
  });

  it('goes to the trash, cannot be edited there and comes back', async () => {
    const { call, put, offer, client, addOffer } = await setup();
    await call('DELETE', `/offers/${offer.id}`);
    expect((await call<OfferSummary[]>('GET', '/offers')).body).toEqual([]);
    expect((await call<OfferSummary[]>('GET', '/offers?trash=1')).body).toHaveLength(1);
    expect((await call<Client>('GET', `/clients/${client.id}`)).body.offersCount).toBe(0);
    expect((await put({})).status).toBe(409);
    expect((await addOffer(client.id, { prices: raisedPrices() })).number).toBe('2026-002');
    await call('POST', `/offers/${offer.id}/restore`);
    expect((await call<Offer>('GET', `/offers/${offer.id}`)).body).toEqual(offer);
  });

  it('is found by number, client, phone and status', async () => {
    const { call } = await setup();
    const count = async (query: string) =>
      (await call<OfferSummary[]>('GET', `/offers?${query}`)).body.length;
    expect(await count('q=2026-001')).toBe(1);
    expect(await count(`q=${encodeURIComponent('клиент')}`)).toBe(1);
    expect(await count('q=69123')).toBe(1);
    expect(await count('q=2026-002')).toBe(0);
    expect(await count('status=draft')).toBe(1);
    expect(await count('status=sent')).toBe(0);
    expect(await count('clientId=x')).toBe(0);
  });
});

describe('prices', () => {
  it('start with test prices and can be replaced', async () => {
    const { call } = await createTestApp();
    expect((await call<PricesResponse>('GET', '/prices')).body.prices).toEqual(DEFAULT_PRICES);
    await call('PUT', '/prices', raisedPrices());
    expect((await call<PricesResponse>('GET', '/prices')).body.prices).toEqual(raisedPrices());
  });

  it('are not replaced with a broken list', async () => {
    const { call } = await createTestApp();
    const broken = { ...raisedPrices(), colors: [] };
    expect((await call('PUT', '/prices', broken)).status).toBe(400);
    expect((await call<PricesResponse>('GET', '/prices')).body.prices).toEqual(DEFAULT_PRICES);
  });
});

describe('backup', () => {
  it('moves everything to an empty installation', async () => {
    const from = await createTestApp();
    const client = await from.addClient();
    const offer = await from.addOffer(client.id, { discountPct: 10 });
    await from.call('PATCH', `/offers/${offer.id}`, { status: 'sent' });
    const gone = await from.addClient({ name: 'В корзине' });
    await from.call('DELETE', `/clients/${gone.id}`);
    await from.call('PUT', '/prices', raisedPrices());
    const { body: backup } = await from.call<Backup>('GET', '/export');

    const to = await createTestApp();
    const res = await to.call('POST', '/import', backup);
    expect(res).toEqual({ status: 200, body: { clients: 2, offers: 1 } });
    expect((await to.call<Backup>('GET', '/export')).body).toEqual(backup);
    expect((await to.call<Client[]>('GET', '/clients?q=69123')).body).toHaveLength(1);
    expect((await to.call('POST', '/import', backup)).status).toBe(200);
    expect((await to.call<Backup>('GET', '/export')).body).toEqual(backup);
  });

  it('changes nothing when a part of the file is wrong', async () => {
    const { call, addClient, addOffer } = await createTestApp();
    const client = await addClient();
    await addOffer(client.id);
    const { body: before } = await call<Backup>('GET', '/export');
    const offer = before.offers[0]!;
    const wrong: object[] = [
      { ...before, prices: raisedPrices(), offers: [{ ...offer, clientId: 'nobody' }] },
      { ...before, prices: raisedPrices(), offers: [{ ...offer, id: 'another' }] },
      { ...before, version: 2 },
      {},
    ];
    for (const file of wrong) {
      expect((await call('POST', '/import', file)).status).toBeGreaterThanOrEqual(400);
    }
    expect((await call<Backup>('GET', '/export')).body).toEqual(before);
  });
});

describe('health', () => {
  it('checks the database', async () => {
    const { call } = await createTestApp();
    expect(await call('GET', '/health')).toEqual({ status: 200, body: { ok: true } });
  });
});

describe('warning about backups', () => {
  const day = 24 * 60 * 60 * 1000;
  const watch = async (content?: string) => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'wc-backup-')), 'last-backup');
    onTestFinished(() => rmSync(path.dirname(file), { recursive: true }));
    if (content !== undefined) writeFileSync(file, content);
    const { call, clock } = await createTestApp(undefined, { backupStatusFile: file });
    const start = clock.now.getTime();
    return async (daysLater = 0) => {
      clock.now = new Date(start + daysLater * day);
      return (await call('GET', '/backup-status')).body;
    };
  };

  it('is silent where nothing makes copies', async () => {
    const { call, clock } = await createTestApp();
    clock.now = new Date(clock.now.getTime() + 30 * day);
    expect((await call('GET', '/backup-status')).body).toEqual({ lastAt: null, stale: false });
  });

  it('comes two days after the last good copy', async () => {
    const status = await watch('2026-12-03T01:00:00Z\n');
    const lastAt = '2026-12-03T01:00:00.000Z';
    expect(await status(1.6)).toEqual({ lastAt, stale: false });
    expect(await status(1.7)).toEqual({ lastAt, stale: true });
  });

  it.each([undefined, '', 'broken'])('gives a new server two days: %j', async (content) => {
    const status = await watch(content);
    expect(await status(1.9)).toEqual({ lastAt: null, stale: false });
    expect(await status(2.1)).toEqual({ lastAt: null, stale: true });
  });
});
