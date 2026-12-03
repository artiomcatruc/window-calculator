import { mkdirSync } from 'node:fs';
import path from 'node:path';

const API_ROOT = path.resolve(import.meta.dirname, '..');

/**
 * Path of the SQLite file, always absolute: the Prisma CLI and the server may be started
 * from different folders and must open the same database.
 */
export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const file = path.resolve(API_ROOT, (env.DATABASE_URL ?? './data/dev.db').replace(/^file:/, ''));
  mkdirSync(path.dirname(file), { recursive: true });
  return `file:${file}`;
}
