const rateLimit = require('express-rate-limit');

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function createLimiter({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, _next, options) => {
      res.status(options.statusCode).json({
        success: false,
        error: { message }
      });
    }
  });
}

function createRateLimiters(overrides = {}) {
  const windowMs = positiveInt(overrides.windowMs ?? process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000);
  return {
    apiLimiter: createLimiter({
      windowMs,
      limit: positiveInt(overrides.apiMax ?? process.env.RATE_LIMIT_API_MAX, 200),
      message: 'Too many requests from this IP. Please try again later.'
    }),
    applicationLimiter: createLimiter({
      windowMs,
      limit: positiveInt(overrides.applicationMax ?? process.env.RATE_LIMIT_APPLICATION_MAX, 15),
      message: 'Too many application submissions. Please wait a few minutes and try again.'
    }),
    adminAuthLimiter: createLimiter({
      windowMs,
      limit: positiveInt(overrides.adminAuthMax ?? process.env.RATE_LIMIT_AUTH_MAX, 15),
      message: 'Too many authentication attempts. Please wait and try again.'
    })
  };
}

module.exports = { createRateLimiters };
