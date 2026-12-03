import helmet from '@fastify/helmet';
import type { ApiErrorBody, ApiErrorCode } from '@wc/core';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { backupStatus } from './backup-status';
import type { Db } from './db';
import { ApiError } from './errors';
import { clientRoutes } from './routes/clients';
import { offerRoutes } from './routes/offers';
import { settingsRoutes } from './routes/settings';

export interface AppOptions {
  db: Db;
  /** Addresses the app is opened at, such as https://example.com. */
  allowedOrigins: readonly string[];
  now?: () => Date;
  /** File with the time of the last good copy of the database. */
  backupStatusFile?: string;
  logger?: FastifyServerOptions['logger'];
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export async function buildApp({
  db,
  allowedOrigins,
  now = () => new Date(),
  backupStatusFile,
  logger,
}: AppOptions) {
  const startedAt = now();
  const app = Fastify({ logger: logger ?? false });

  const fail = (status: number, code: ApiErrorCode, message: string) => ({
    status,
    body: { error: { code, message } } satisfies ApiErrorBody,
  });

  app.setErrorHandler((error: Error & { statusCode?: number }, req, reply) => {
    let result;
    if (error instanceof ApiError) result = fail(error.status, error.code, error.message);
    else if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
      result = fail(error.statusCode, 'validation', 'Неверный запрос');
    } else {
      req.log.error(error);
      result = fail(500, 'internal', 'Ошибка на сервере');
    }
    return reply.code(result.status).send(result.body);
  });

  app.setNotFoundHandler((_req, reply) => {
    const { status, body } = fail(404, 'not_found', 'Нет такого адреса');
    return reply.code(status).send(body);
  });

  await app.register(helmet);

  // The browser adds the Caddy login to requests from any site, so a change is accepted
  // only when it comes from a page of this app.
  app.addHook('onRequest', async (req) => {
    if (SAFE_METHODS.has(req.method)) return;
    if (!req.headers.origin || !allowedOrigins.includes(req.headers.origin)) {
      throw new ApiError(403, 'forbidden_origin', 'Запрос с чужого сайта отклонён');
    }
  });

  // Client data must not stay in the browser cache.
  app.addHook('onSend', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  await app.register(
    async (api) => {
      api.get('/health', async () => {
        await db.$queryRawUnsafe('SELECT 1');
        return { ok: true };
      });
      api.get('/backup-status', () => backupStatus(backupStatusFile, startedAt, now()));
      clientRoutes(api, db);
      offerRoutes(api, db, now);
      settingsRoutes(api, db, now);
    },
    { prefix: '/api/v1' },
  );

  return app;
}
