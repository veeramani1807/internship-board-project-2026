require('dotenv').config({ path: require('./config/admin-env').adminEnvPath() });
const express = require('express');
const cors = require('cors');
const path = require('node:path');
require('./config/database');
const api = require('./routes/api');
const adminAuth = require('./middleware/admin-auth');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (req, res) => res.json({ success: true, data: { status: 'ok', database: 'sqlite' } }));
app.use('/api', api);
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

const port = Number(process.env.PORT) || 3000;
if (require.main === module) app.listen(port, () => console.log(`InternHub running at http://localhost:${port}`));
module.exports = app;
