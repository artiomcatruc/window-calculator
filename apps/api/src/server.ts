import { buildApp } from './app';
import { createDb, prepareDb } from './db';

const production = process.env.NODE_ENV === 'production';
const origins = process.env.APP_ORIGIN?.split(',').map((origin) => origin.trim());
if (production && !origins) throw new Error('APP_ORIGIN is required in production');

const db = createDb();
await prepareDb(db);

const app = await buildApp({
  db,
  allowedOrigins: origins ?? ['http://localhost:5173', 'http://127.0.0.1:5173'],
  backupStatusFile: process.env.BACKUP_STATUS_FILE,
  logger: {
    level: process.env.LOG_LEVEL ?? 'info',
    serializers: {
      // Without the query string: search text holds client names and phones.
      req: (req) => ({ method: req.method, url: req.url?.split('?')[0] }),
    },
  },
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close();
    await db.$disconnect();
    process.exit(0);
  });
}

await app.listen({
  host: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 3001),
});
