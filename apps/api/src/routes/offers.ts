import {
  idParamSchema,
  nextOfferNumber,
  type Offer,
  type OfferInput,
  offerInputSchema,
  type OfferItem,
  offerPatchSchema,
  offerStatusSchema,
  type OfferSummary,
  offerTotals,
  offerUpdateSchema,
  priceInputs,
  type PriceList,
  todayInChisinau,
  UnknownPriceItemError,
} from '@wc/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Db, readPrices, toJson } from '../db';
import { ApiError, notFound, parse } from '../errors';
import { Prisma, type Offer as OfferRow } from '../generated/prisma/client';
import { searchFilter, searchText } from '../search';

const listQuerySchema = z.object({
  q: z.string().max(200).default(''),
  status: offerStatusSchema.optional(),
  clientId: z.string().max(64).optional(),
  trash: z.enum(['0', '1']).default('0'),
});

/** SQLite holds more, but Prisma's Int is 32-bit: about 21 million lei per offer. */
const MAX_TOTAL = 2_147_483_647;

const toSummary = (row: Omit<OfferRow, 'items' | 'prices'>): OfferSummary => ({
  id: row.id,
  number: row.number,
  date: row.date,
  status: row.status as OfferSummary['status'],
  lang: row.lang as OfferSummary['lang'],
  clientId: row.clientId,
  client: row.client as unknown as OfferSummary['client'],
  itemsCount: row.itemsCount,
  discountPct: row.discountPct,
  subtotal: row.subtotal,
  discount: row.discount,
  total: row.total,
  deletedAt: row.deletedAt?.toISOString() ?? null,
});

const toOffer = (row: OfferRow): Offer => ({
  ...toSummary(row),
  items: row.items as unknown as OfferItem[],
  prices: row.prices as unknown as PriceList,
});

export const offerSearch = (number: string, client: OfferSummary['client']) =>
  searchText([number, client.name, client.address], client.phone);

function priceItems(
  inputs: OfferInput['items'],
  prices: PriceList,
  frozen: OfferItem[] = [],
): OfferItem[] {
  try {
    return priceInputs(inputs, prices, frozen);
  } catch (error) {
    if (!(error instanceof UnknownPriceItemError)) throw error;
    throw new ApiError(422, 'unknown_price_item', `В прайсе нет позиции «${error.id}»`);
  }
}

function countTotals(items: OfferItem[], input: OfferInput) {
  const totals = offerTotals(items, input.discountPct);
  if (totals.subtotal > MAX_TOTAL) {
    throw new ApiError(422, 'too_expensive', 'Слишком большая сумма оферты');
  }
  if (totals.total !== input.expectedTotal) {
    throw new ApiError(
      409,
      'price_changed',
      'Цены изменились, проверьте сумму и сохраните ещё раз',
    );
  }
  return totals;
}

export function offerRoutes(app: FastifyInstance, db: Db, now: () => Date) {
  const requireOffer = async (id: string) => {
    const row = await db.offer.findUnique({ where: { id } });
    if (!row) throw notFound('Оферта');
    return row;
  };

  const snapshotClient = async (id: string) => {
    const client = await db.client.findUnique({ where: { id } });
    if (!client) throw notFound('Клиент');
    if (client.deletedAt) {
      throw new ApiError(409, 'client_deleted', 'Клиент в корзине — сначала верните его');
    }
    return { name: client.name, phone: client.phone, address: client.address };
  };

  type NewOffer = Omit<Prisma.OfferUncheckedCreateInput, 'number' | 'date' | 'search' | 'client'>;

  /** The number is unique; if another request took it first, the next one is tried. */
  const insertOffer = async (data: NewOffer, client: OfferSummary['client']) => {
    const date = todayInChisinau(now());
    const year = Number(date.slice(0, 4));
    for (let attempt = 0; ; attempt++) {
      const rows = await db.offer.findMany({
        where: { number: { startsWith: `${year}-` } },
        select: { number: true },
      });
      const number = nextOfferNumber(
        rows.map((row) => row.number),
        year,
      );
      try {
        return await db.offer.create({
          data: {
            ...data,
            number,
            date,
            client: toJson(client),
            search: offerSearch(number, client),
          },
        });
      } catch (error) {
        const taken =
          error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!taken || attempt >= 5) throw error;
      }
    }
  };

  app.get('/offers', async (req) => {
    const { q, status, clientId, trash } = parse(listQuerySchema, req.query);
    const rows = await db.offer.findMany({
      where: {
        deletedAt: trash === '1' ? { not: null } : null,
        ...(status && { status }),
        ...(clientId && { clientId }),
      },
      orderBy: { createdAt: 'desc' },
      omit: { items: true, prices: true },
    });
    return rows.filter(searchFilter(q)).map(toSummary);
  });

  app.post('/offers', async (req, reply) => {
    const input = parse(offerInputSchema, req.body);
    const client = await snapshotClient(input.clientId);
    const { prices } = await readPrices(db);
    const items = priceItems(input.items, prices);
    const totals = countTotals(items, input);
    const row = await insertOffer(
      {
        status: 'draft',
        lang: input.lang,
        clientId: input.clientId,
        discountPct: input.discountPct,
        ...totals,
        items: toJson(items),
        itemsCount: items.length,
        prices: toJson(prices),
      },
      client,
    );
    return reply.code(201).send(toOffer(row));
  });

  app.get('/offers/:id', async (req) => {
    const { id } = parse(idParamSchema, req.params);
    return toOffer(await requireOffer(id));
  });

  app.put('/offers/:id', async (req) => {
    const { id } = parse(idParamSchema, req.params);
    const input = parse(offerUpdateSchema, req.body);
    const row = await requireOffer(id);
    if (row.deletedAt) throw new ApiError(409, 'conflict', 'Оферта в корзине — сначала верните её');
    const saved = toOffer(row);

    const client = await snapshotClient(input.clientId).catch((error: unknown) => {
      // The client may already be in the trash; the offer keeps the data it was made with.
      const sameClient = input.clientId === saved.clientId;
      if (sameClient && error instanceof ApiError && error.code === 'client_deleted') {
        return saved.client;
      }
      throw error;
    });

    const prices = input.reprice ? (await readPrices(db)).prices : saved.prices;
    const items = priceItems(input.items, prices, input.reprice ? [] : saved.items);
    const totals = countTotals(items, input);
    const updated = await db.offer.update({
      where: { id },
      data: {
        lang: input.lang,
        clientId: input.clientId,
        client: toJson(client),
        search: offerSearch(saved.number, client),
        discountPct: input.discountPct,
        ...totals,
        items: toJson(items),
        itemsCount: items.length,
        prices: toJson(prices),
        // New prices start a new validity period.
        ...(input.reprice && { date: todayInChisinau(now()) }),
      },
    });
    return toOffer(updated);
  });

  app.patch('/offers/:id', async (req) => {
    const { id } = parse(idParamSchema, req.params);
    const patch = parse(offerPatchSchema, req.body);
    await requireOffer(id);
    return toOffer(await db.offer.update({ where: { id }, data: patch }));
  });

  app.post('/offers/:id/duplicate', async (req, reply) => {
    const { id } = parse(idParamSchema, req.params);
    const source = toOffer(await requireOffer(id));
    const client = await snapshotClient(source.clientId);
    const { prices } = await readPrices(db);
    const items = priceItems(source.items, prices);
    const totals = offerTotals(items, source.discountPct);
    const row = await insertOffer(
      {
        status: 'draft',
        lang: source.lang,
        clientId: source.clientId,
        discountPct: source.discountPct,
        ...totals,
        items: toJson(items),
        itemsCount: items.length,
        prices: toJson(prices),
      },
      client,
    );
    return reply.code(201).send(toOffer(row));
  });

  const setDeleted = async (id: string, deletedAt: Date | null) => {
    await requireOffer(id);
    return toSummary(await db.offer.update({ where: { id }, data: { deletedAt } }));
  };

  app.delete('/offers/:id', (req) => setDeleted(parse(idParamSchema, req.params).id, now()));
  app.post('/offers/:id/restore', (req) => setDeleted(parse(idParamSchema, req.params).id, null));
}
