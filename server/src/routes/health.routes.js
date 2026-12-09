import { Router } from 'express';
import { env } from '../config/env.js';
import { checkSupabaseHealth } from '../config/supabase.js';

export function createHealthRouter({ healthProbe = checkSupabaseHealth } = {}) {
  const router = Router();

  router.get('/', async (_req, res) => {
    const supabase = await healthProbe();

    res.json({
      success: true,
      data: {
        service: 'FindMate AI API',
        version: '1.0.0',
        phase: 9,
        environment: env.NODE_ENV,
        timestamp: new Date().toISOString(),
        capabilities: {
          database: supabase,
          ai: {
            mode: env.geminiConfigured ? 'gemini_live' : 'local_fallback',
            model: env.GEMINI_MODEL,
            configured: env.geminiConfigured,
          },
          queue: {
            mode: env.redisConfigured ? 'bullmq_redis' : 'in_process_fallback',
            configured: env.redisConfigured,
          },
          demoPasswordReset: env.demoPasswordResetEnabled,
        },
      },
    });
  });

  return router;
}
