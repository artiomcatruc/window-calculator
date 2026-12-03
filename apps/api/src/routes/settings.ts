import { type Backup, backupSchema, priceListSchema, type PricesResponse } from '@wc/core';
import type { FastifyInstance } from 'fastify';
import { type Db, readPrices, toJson, writePrices } from '../db';
import { ApiError, parse } from '../errors';
import type { Prisma } from '../generated/prisma/client';
import { clientSearch } from './clients';
import { offerSearch } from './offers';

const BACKUP_LIMIT = 50 * 1024 * 1024;

export function settingsRoutes(app: FastifyInstance, db: Db, now: () => Date) {
  app.get('/prices', async (): Promise<PricesResponse> => {
    const { prices, updatedAt } = await readPrices(db);
    return { prices, updatedAt: updatedAt.toISOString() };
  });

  app.put('/prices', async (req): Promise<PricesResponse> => {
    const { prices, updatedAt } = await writePrices(db, parse(priceListSchema, req.body));
    return { prices, updatedAt: updatedAt.toISOString() };
  });

  app.get('/export', async (): Promise<Backup> => {
    const [{ prices }, clients, offers] = await db.$transaction(async (tx) => [
      await readPrices(tx),
      await tx.client.findMany({ orderBy: { createdAt: 'asc' } }),
      await tx.offer.findMany({ orderBy: { createdAt: 'asc' } }),
    ]);
    // Rows were validated when they were written; the schema drops internal columns.
    return backupSchema.parse({
      version: 1,
      exportedAt: now().toISOString(),
      prices,
      clients: clients.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        deletedAt: row.deletedAt?.toISOString() ?? null,
      })),
      offers: offers.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        deletedAt: row.deletedAt?.toISOString() ?? null,
      })),
    });
  });

  /** Adds what is missing and overwrites records with the same id. All or nothing. */
  app.post('/import', { bodyLimit: BACKUP_LIMIT }, async (req) => {
    const backup = parse(backupSchema, req.body);
    const importAll = async (tx: Prisma.TransactionClient) => {
      await writePrices(tx, backup.prices);
      for (const { id, ...client } of backup.clients) {
        const data = { ...client, search: clientSearch(client) };
        await tx.client.upsert({ where: { id }, create: { id, ...data }, update: data });
      }
      for (const { id, ...offer } of backup.offers) {
        const client = await tx.client.findUnique({ where: { id: offer.clientId } });
        if (!client) {
          throw new ApiError(400, 'validation', `В копии нет клиента оферты ${offer.number}`);
        }
        const sameNumber = await tx.offer.findUnique({ where: { number: offer.number } });
        if (sameNumber && sameNumber.id !== id) {
          throw new ApiError(409, 'conflict', `Номер ${offer.number} уже занят другой офертой`);
        }
        const data = {
          ...offer,
          items: toJson(offer.items),
          prices: toJson(offer.prices),
          client: toJson(offer.client),
          itemsCount: offer.items.length,
          search: offerSearch(offer.number, offer.client),
        };
        await tx.offer.upsert({ where: { id }, create: { id, ...data }, update: data });
      }
    };
    await db.$transaction(importAll, { timeout: 60_000 });
    return { clients: backup.clients.length, offers: backup.offers.length };
  });
}
