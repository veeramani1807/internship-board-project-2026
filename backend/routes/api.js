const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const internships = require('../controllers/internships');
const applications = require('../controllers/applications');
const adminAuth = require('../middleware/admin-auth');

const router = express.Router();
const idParam = param('id').trim().notEmpty().withMessage('id is required');
const internshipValidation = [
  body('title').trim().notEmpty().withMessage('title is required'),
  body('domain').trim().notEmpty().withMessage('domain is required'),
  body('mode').isIn(['Online', 'Offline', 'Hybrid', 'Remote']).withMessage('mode must be Online, Offline, Hybrid, or Remote'),
  body('location').trim().notEmpty().withMessage('location is required'),
  body().custom(v => { const weeks = Number(v.duration_weeks ?? v.durationWeeks ?? (parseInt(v.duration, 10) || NaN)); return Number.isInteger(weeks) && weeks > 0; }).withMessage('duration_weeks must be a positive integer'),
  body().custom(v => Number.isInteger(Number(v.openings ?? 1)) && Number(v.openings ?? 1) > 0).withMessage('openings must be a positive integer')
];
const applicationValidation = [
  body('internship_id').trim().notEmpty().withMessage('internship_id is required'),
  body('applicant_name').trim().notEmpty().withMessage('applicant_name is required'),
  body('applicant_email').trim().isEmail().withMessage('applicant_email must be a valid email'),
  body('applicant_phone').optional({ values: 'falsy' }).isLength({ max: 40 }),
  body('current_year').optional({ values: 'falsy' }).isLength({ max: 80 }),
  body('college_name').optional({ values: 'falsy' }).isLength({ max: 200 }),
  body('domain').optional({ values: 'falsy' }).isLength({ max: 120 }),
  body('expected_graduation').optional({ values: 'falsy' }).isLength({ max: 20 }),
  body('why_join').optional({ values: 'falsy' }).isLength({ max: 5000 })
];
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, error: { message: 'Validation failed', details: errors.array().map(({ path, msg }) => ({ field: path, message: msg })) } });
  next();
};

router.post('/admin/setup', adminAuth.requireAdmin, adminAuth.sameOrigin, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(403).json({ success: false, error: { message: 'Admin self-registration is disabled. Configure credentials through the backend environment.' } });
});

router.post('/admin/login', adminAuth.sameOrigin, [
  body('username').isString().trim().notEmpty().withMessage('username is required'),
  body('password').isString().notEmpty().withMessage('password is required')
], validate, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const attemptKey = req.ip || req.socket.remoteAddress || 'unknown';
  if (!adminAuth.loginAllowed(attemptKey)) {
    return res.status(429).json({ success: false, error: { message: 'Too many failed sign-in attempts. Try again later.' } });
  }
  const valid = await adminAuth.credentialsMatch(req.body.username, req.body.password);
  if (valid === null) return res.status(503).json({ success: false, error: { message: 'Admin authentication is not configured' } });
  if (!valid) {
    adminAuth.recordLoginFailure(attemptKey);
    return res.status(401).json({ success: false, error: { message: 'Invalid username or password' } });
  }
  adminAuth.clearLoginFailures(attemptKey);
  const ttl = adminAuth.sessionTtlSeconds();
  const { token, session } = adminAuth.createSession(req.body.username, 'admin', Date.now(), ttl);
  adminAuth.setSessionCookie(res, token, ttl);
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ success: true, data: { username: session.username, expires_at: new Date(session.expiresAt).toISOString() } });
});
router.get('/admin/session', adminAuth.requireAdmin, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, data: { username: req.adminSession.username, expires_at: new Date(req.adminSession.expiresAt).toISOString() } });
});
router.post('/admin/logout', adminAuth.sameOrigin, (req, res) => {
  adminAuth.revokeSession(adminAuth.getToken(req));
  adminAuth.clearSessionCookie(res);
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ success: true, data: { logged_out: true } });
});
const applicationRoutes = (base) => {
  router.get(base, adminAuth.requireAdmin, applications.list);
  router.get(`${base}/:id`, adminAuth.requireAdmin, param('id').isInt({ min: 1 }), validate, applications.get);
  router.post(base, applicationValidation, validate, applications.create);
  router.put(`${base}/:id`, adminAuth.requireAdmin, adminAuth.sameOrigin, [param('id').isInt({ min: 1 }), ...applicationValidation], validate, applications.update);
  router.delete(`${base}/:id`, adminAuth.requireAdmin, adminAuth.sameOrigin, param('id').isInt({ min: 1 }), validate, applications.remove);
};

router.get('/internships', internships.list);
router.get('/internships/:id', idParam, validate, internships.get);
router.post('/internships', adminAuth.requireAdmin, adminAuth.sameOrigin, internshipValidation, validate, internships.create);
router.put('/internships/:id', adminAuth.requireAdmin, adminAuth.sameOrigin, [idParam, ...internshipValidation], validate, internships.update);
router.delete('/internships/:id', adminAuth.requireAdmin, adminAuth.sameOrigin, idParam, validate, internships.remove);
applicationRoutes('/applications');
module.exports = router;
