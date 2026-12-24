import { app } from './app.js';
import { env } from './config/env.js';
import { startArchivePurgeMonitor } from './modules/archive/archive-purge.monitor.js';
import { startLegacyReleaseMonitor } from './modules/legacy/legacy-release.monitor.js';

app.listen(env.port, '0.0.0.0', () => {
  console.log(`FamilyOS API listening on 0.0.0.0:${env.port}`);
  startLegacyReleaseMonitor();
  startArchivePurgeMonitor();
});
