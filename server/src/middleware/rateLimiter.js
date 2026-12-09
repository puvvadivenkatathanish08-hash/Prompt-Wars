import rateLimit from 'express-rate-limit';

function buildLimiter({ windowMs, max, message, skipInTest = true }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => skipInTest && process.env.NODE_ENV === 'test' && process.env.ENABLE_TEST_RATE_LIMIT !== 'true',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message,
        },
      });
    },
  });
}

export const apiLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 250,
  message: 'Too many requests. Please slow down and try again shortly.',
});

export const authLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
});

export const reportLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Report submission limit reached. Please try again later.',
});

export const claimLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many verification or claim attempts. Please wait before trying again.',
});

export const aiLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'AI processing rate limit reached. Please try again shortly.',
});
