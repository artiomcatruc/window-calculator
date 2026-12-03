import { randomUUID } from 'node:crypto';
import { copyFileSync } from 'node:fs';
import path from 'node:path';
import {
  type Client,
  createConfig,
  createItem,
  DEFAULT_PRICES,
  type Offer,
  offerTotals,
  type PriceList,
  type WindowConfig,
  type WindowTypeId,
} from '@wc/core';
import type { InjectOptions } from 'fastify';
import { inject, onTestFinished } from 'vitest';
import { buildApp } from '../src/app';
import { createDb, prepareDb } from '../src/db';

export const ORIGIN = 'http://localhost:5173';

export async function createTestApp(
  start = '2026-12-03T10:00:00Z',
  options: { backupStatusFile?: string } = {},
) {
  const file = path.join(path.dirname(inject('emptyDb')), `${randomUUID()}.db`);
  copyFileSync(inject('emptyDb'), file);
  const db = createDb(`file:${file}`);
  await prepareDb(db);
  const clock = { now: new Date(start) };
  const app = await buildApp({ db, allowedOrigins: [ORIGIN], now: () => clock.now, ...options });
  onTestFinished(async () => {
    await app.close();
    await db.$disconnect();
  });

  const call = async <T = unknown>(
    method: NonNullable<InjectOptions['method']>,
    url: string,
    payload?: object,
  ) => {
    const res = await app.inject({
      method,
      url: `/api/v1${url}`,
      headers: { origin: ORIGIN },
      ...(payload && { payload }),
    });
    return { status: res.statusCode, body: res.json<T>() };
  };

  const addClient = async (patch: object = {}) =>
    (await call<Client>('POST', '/clients', { ...CLIENT, ...patch })).body;

  const addOffer = async (clientId: string, patch: Parameters<typeof offerInput>[1] = {}) =>
    (await call<Offer>('POST', '/offers', offerInput(clientId, patch))).body;

  return { app, db, clock, call, addClient, addOffer };
}

export const CLIENT = {
  name: 'Тест Клиент',
  phone: '069 123 456',
  address: 'ул. Тестовая, 1',
  note: '',
  lang: 'ru',
};

export const config = (type: WindowTypeId = 'double', patch: Partial<WindowConfig> = {}) => ({
  ...createConfig(type, DEFAULT_PRICES),
  ...patch,
});

export const totalOf = (
  configs: WindowConfig[],
  discountPct = 0,
  prices: PriceList = DEFAULT_PRICES,
) =>
  offerTotals(
    configs.map((c, i) => createItem(String(i), c, prices)),
    discountPct,
  ).total;

export function offerInput(
  clientId: string,
  {
    configs = [config()],
    discountPct = 0,
    prices = DEFAULT_PRICES,
    ...rest
  }: {
    configs?: WindowConfig[];
    discountPct?: number;
    prices?: PriceList;
  } & Record<string, unknown> = {},
) {
  return {
    clientId,
    lang: 'ru',
    discountPct,
    items: configs.map((c, i) => ({ id: `item-${i}`, config: c })),
    expectedTotal: totalOf(configs, discountPct, prices),
    ...rest,
  };
}

export function raisedPrices(): PriceList {
  const prices = structuredClone(DEFAULT_PRICES);
  prices.profiles.forEach((profile) => (profile.pricePerM2 += 50_000));
  return prices;
}
