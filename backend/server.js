require('dotenv').config({ path: require('./config/admin-env').adminEnvPath() });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('node:path');
require('./config/database');
const { createApiRouter } = require('./routes/api');
const { createRateLimiters } = require('./middleware/rate-limit');
const adminAuth = require('./middleware/admin-auth');
const { notFound, errorHandler } = require('./middleware/errors');

function createApp(rateLimitOverrides = {}) {
  const app = express();
  const limiters = createRateLimiters(rateLimitOverrides);
  const allowedOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean)
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];

  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", ...allowedOrigins],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
      }
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginEmbedderPolicy: false
  }));
  app.use(cors({ origin: allowedOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', limiters.apiLimiter);
  app.get('/api/health', (req, res) => res.json({ success: true, data: { status: 'ok', database: 'sqlite' } }));
  app.use('/api', createApiRouter(limiters));

  // Serve the existing static frontend from the repository root.
  const frontendRoot = path.resolve(__dirname, '..');
  app.get('/admin.html', adminAuth.protectDashboard, (req, res) => res.sendFile(path.join(frontendRoot, 'admin.html')));
  app.get('/admin-signup.html', adminAuth.protectDashboard, (req, res) => res.redirect(303, '/admin.html'));
  app.use((req, res, next) => {
    let decodedPath = req.path;
    try {
      // Decode repeatedly so encoded separators cannot bypass the backend file block.
      for (let i = 0; i < 3; i += 1) {
        const nextPath = decodeURIComponent(decodedPath);
        if (nextPath === decodedPath) break;
        decodedPath = nextPath;
      }
    } catch (_) {
      return res.status(400).json({ success: false, error: { message: 'Invalid URL path' } });
    }
    const resolvedPath = path.resolve(frontendRoot, `.${decodedPath}`);
    const relativePath = path.relative(frontendRoot, resolvedPath);
    const firstPathSegment = relativePath.split(path.sep)[0].toLowerCase();
    if (firstPathSegment === 'backend' || relativePath === '..' || relativePath.startsWith(`..${path.sep}`)) {
      return res.status(404).json({ success: false, error: { message: 'Not found' } });
    }
    return next();
  });
  app.use(express.static(frontendRoot));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

const app = createApp();
app.createApp = createApp;

const port = Number(process.env.PORT) || 3000;
if (require.main === module) app.listen(port, () => console.log(`InternHub running at http://localhost:${port}`));
module.exports = app;
