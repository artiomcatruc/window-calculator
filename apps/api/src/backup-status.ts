import { readFile } from 'node:fs/promises';
import type { BackupStatus } from '@wc/core';

const STALE_AFTER_MS = 48 * 60 * 60 * 1000;

/**
 * The nightly backup writes the time of its last success into the file.
 * Without a file name (on a developer's computer) there is nothing to watch.
 */
export async function backupStatus(
  file: string | undefined,
  startedAt: Date,
  now: Date,
): Promise<BackupStatus> {
  if (!file) return { lastAt: null, stale: false };
  const text = await readFile(file, 'utf8').catch(() => '');
  const time = Date.parse(text.trim());
  const lastAt = Number.isNaN(time) ? null : new Date(time);
  // A new installation gets the same two days to make its first copy.
  return {
    lastAt: lastAt?.toISOString() ?? null,
    stale: now.getTime() - (lastAt ?? startedAt).getTime() > STALE_AFTER_MS,
  };
}
