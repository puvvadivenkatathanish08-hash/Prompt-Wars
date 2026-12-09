import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export function createQueueService() {
  const handlers = new Map();
  const pendingJobs = [];
  let activeCount = 0;
  const maxConcurrency = 3;

  function registerHandler(jobName, handlerFn) {
    handlers.set(jobName, handlerFn);
  }

  async function processNext() {
    if (activeCount >= maxConcurrency || pendingJobs.length === 0) return;

    const job = pendingJobs.shift();
    if (!job) return;

    activeCount += 1;
    const handler = handlers.get(job.name);

    try {
      if (!handler) {
        throw new Error(`No handler registered for job: ${job.name}`);
      }
      const result = await handler(job.data);
      job.resolve(result);
    } catch (err) {
      if (job.attempts < job.maxRetries) {
        job.attempts += 1;
        const delayMs = 250 * job.attempts;
        logger.warn('Retrying in-process agent job', {
          jobName: job.name,
          attempt: job.attempts,
          delayMs,
          error: err instanceof Error ? err.message : String(err),
        });
        setTimeout(() => {
          pendingJobs.push(job);
          processNext();
        }, delayMs);
      } else {
        job.reject(err);
      }
    } finally {
      activeCount -= 1;
      processNext();
    }
  }

  function enqueue(name, data, { maxRetries = 2 } = {}) {
    return new Promise((resolve, reject) => {
      pendingJobs.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        data,
        attempts: 0,
        maxRetries,
        resolve,
        reject,
      });
      // Schedule asynchronously so HTTP response is never blocked unless awaited
      queueMicrotask(() => processNext());
    });
  }

  return {
    mode: env.redisConfigured ? 'bullmq_redis' : 'in_process_fallback',
    registerHandler,
    enqueue,
    getStats() {
      return {
        mode: env.redisConfigured ? 'bullmq_redis' : 'in_process_fallback',
        queued: pendingJobs.length,
        active: activeCount,
      };
    },
  };
}
