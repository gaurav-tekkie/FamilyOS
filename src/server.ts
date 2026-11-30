import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

app.listen(env.port, () => {
  logger.info({ port: env.port }, 'FamilyOS API listening');
});
