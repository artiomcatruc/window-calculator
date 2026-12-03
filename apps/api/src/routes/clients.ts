import { type Client, type ClientInput, clientInputSchema, idParamSchema } from '@wc/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db';
import { notFound, parse } from '../errors';
import type { Client as ClientRow } from '../generated/prisma/client';
import { searchFilter, searchText } from '../search';

const listQuerySchema = z.object({
  q: z.string().max(200).default(''),
  trash: z.enum(['0', '1']).default('0'),
});

const withCount = { _count: { select: { offers: { where: { deletedAt: null } } } } } as const;

const toClient = (row: ClientRow & { _count: { offers: number } }): Client => ({
  id: row.id,
  name: row.name,
  phone: row.phone,
  address: row.address,
  note: row.note,
  lang: row.lang as Client['lang'],
  createdAt: row.createdAt.toISOString(),
  deletedAt: row.deletedAt?.toISOString() ?? null,
  offersCount: row._count.offers,
});

export const clientSearch = (client: Pick<ClientInput, 'name' | 'address' | 'phone'>) =>
  searchText([client.name, client.address], client.phone);

export function clientRoutes(app: FastifyInstance, db: Db) {
  const requireClient = async (id: string) => {
    const row = await db.client.findUnique({ where: { id }, include: withCount });
    if (!row) throw notFound('Клиент');
    return row;
  };

  app.get('/clients', async (req) => {
    const { q, trash } = parse(listQuerySchema, req.query);
    const rows = await db.client.findMany({
      where: { deletedAt: trash === '1' ? { not: null } : null },
      include: withCount,
      orderBy: { createdAt: 'desc' },
    });
    return rows.filter(searchFilter(q)).map(toClient);
  });

  app.post('/clients', async (req, reply) => {
    const input = parse(clientInputSchema, req.body);
    const row = await db.client.create({
      data: { ...input, search: clientSearch(input) },
      include: withCount,
    });
    return reply.code(201).send(toClient(row));
  });

  app.get('/clients/:id', async (req) => {
    const { id } = parse(idParamSchema, req.params);
    return toClient(await requireClient(id));
  });

  app.put('/clients/:id', async (req) => {
    const { id } = parse(idParamSchema, req.params);
    const input = parse(clientInputSchema, req.body);
    await requireClient(id);
    const row = await db.client.update({
      where: { id },
      data: { ...input, search: clientSearch(input) },
      include: withCount,
    });
    return toClient(row);
  });

  const setDeleted = async (id: string, deletedAt: Date | null) => {
    await requireClient(id);
    const row = await db.client.update({ where: { id }, data: { deletedAt }, include: withCount });
    return toClient(row);
  };

  app.delete('/clients/:id', (req) => setDeleted(parse(idParamSchema, req.params).id, new Date()));
  app.post('/clients/:id/restore', (req) => setDeleted(parse(idParamSchema, req.params).id, null));
}
