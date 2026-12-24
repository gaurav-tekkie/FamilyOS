import { purgeExpiredArchives } from './archive-purge.js';

const INTERVAL_MS = 15 * 60 * 1000;
let started = false;

export function startArchivePurgeMonitor(): void {
  if (started) return;
  started = true;
  const tick = () => {
    void purgeExpiredArchives().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Archive purge failed';
      console.error(`Archive purge: ${message}`);
    });
  };
  tick();
  setInterval(tick, INTERVAL_MS).unref?.();
}
