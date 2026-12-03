import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { DEFAULT_PRICES, type PriceList } from '@wc/core';
import { databaseUrl } from './database-url';
import { type Prisma, PrismaClient } from './generated/prisma/client';

export type Db = PrismaClient;

export const createDb = (url = databaseUrl()): Db =>
  new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

/** Plain data going into a Json column. */
export const toJson = (value: unknown) => value as Prisma.InputJsonValue;

const SETTINGS_ID = 1;

/** Run once at start: readers do not block the writer, and a new database gets test prices. */
export async function prepareDb(db: Db): Promise<void> {
  await db.$queryRawUnsafe('PRAGMA journal_mode = WAL');
  await db.settings.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, prices: toJson(DEFAULT_PRICES) },
    update: {},
  });
}

export async function readPrices(db: Pick<Db, 'settings'>) {
  const row = await db.settings.findUniqueOrThrow({ where: { id: SETTINGS_ID } });
  return { prices: row.prices as unknown as PriceList, updatedAt: row.updatedAt };
}

export async function writePrices(db: Pick<Db, 'settings'>, prices: PriceList) {
  const data = { prices: toJson(prices) };
  const row = await db.settings.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, ...data },
    update: data,
  });
  return { prices, updatedAt: row.updatedAt };
}
