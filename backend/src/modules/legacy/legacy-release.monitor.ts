import { evaluateLegacyReleases, legacyAutomationEnabled } from './legacy-release.service.js';

const INTERVAL_MS = 60 * 1000;
let started = false;

/** Server-side clock. The phone being open or its clock changing does not move a plan forward. */
export function startLegacyReleaseMonitor(): void {
  if (started) return;
  started = true;
  const tick = () => {
    if (!legacyAutomationEnabled()) return;
    void evaluateLegacyReleases().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Legacy monitor failed';
      console.error(`Legacy verification monitor: ${message}`);
    });
  };
  tick();
  setInterval(tick, INTERVAL_MS).unref?.();
}
