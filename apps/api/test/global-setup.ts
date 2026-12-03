import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  interface ProvidedContext {
    emptyDb: string;
  }
}

/** One migrated empty database; every test works with its own copy. */
export default function setup(project: TestProject) {
  const dir = mkdtempSync(path.join(tmpdir(), 'wc-api-'));
  const emptyDb = path.join(dir, 'empty.db');
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, DATABASE_URL: `file:${emptyDb}` },
    stdio: 'pipe',
  });
  project.provide('emptyDb', emptyDb);
  return () => rmSync(dir, { recursive: true, force: true });
}
