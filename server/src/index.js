import { env } from './config/env.js';
import { getSupabaseClients } from './config/supabase.js';
import { createApp } from './app.js';
import { ensureDemoSeededIfEmpty } from './scripts/seedDemo.js';
import { logger } from './utils/logger.js';

const app = createApp();
const db = getSupabaseClients();

ensureDemoSeededIfEmpty()
  .catch((err) => {
    logger.warn('Auto-seed check warning', {
      error: err instanceof Error ? err.message : String(err),
    });
  })
  .finally(() => {
    app.listen(env.PORT, () => {
      logger.info(`FindMate AI server listening on http://localhost:${env.PORT}`, {
        env: env.NODE_ENV,
        dbMode: db.mode,
        geminiMode: env.geminiConfigured ? 'gemini_live' : 'local_fallback',
        queueMode: env.redisConfigured ? 'bullmq_redis' : 'in_process_fallback',
      });
    });
  });
