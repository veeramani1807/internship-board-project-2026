const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const internships = require('../controllers/internships');
const applications = require('../controllers/applications');
const adminAuth = require('../middleware/admin-auth');
const { createRateLimiters } = require('../middleware/rate-limit');

const idParam = param('id').isString().trim().notEmpty().withMessage('id is required').isLength({ max: 80 }).withMessage('id must be 80 characters or fewer');

const internshipQueryValidation = [
  query('search').optional().isString().withMessage('search must be a string').isLength({ max: 120 }).withMessage('search must be 120 characters or fewer'),
  query('domain').optional().isString().withMessage('domain must be a string').isLength({ max: 120 }).withMessage('domain must be 120 characters or fewer'),
  query('mode').optional().isString().withMessage('mode must be a string').isIn(['Online', 'Offline', 'Hybrid', 'Remote']).withMessage('mode must be Online, Offline, Hybrid, or Remote'),
  query('location').optional().isString().withMessage('location must be a string').isLength({ max: 160 }).withMessage('location must be 160 characters or fewer')
];

const applicationQueryValidation = [
  query('internship_id').optional().isString().withMessage('internship_id must be a string').isLength({ max: 80 }),
  query('applicant_email').optional().isString().withMessage('applicant_email must be a string').isLength({ max: 254 }),
  query('domain').optional().isString().withMessage('domain must be a string').isLength({ max: 120 }),
  query('search').optional().isString().withMessage('search must be a string').isLength({ max: 120 })
];

const internshipValidation = [
  body('id').optional({ values: 'falsy' }).isString().withMessage('id must be a string').trim().isLength({ max: 80 }).withMessage('id must be 80 characters or fewer'),
  body('title').isString().withMessage('title must be a string').trim().notEmpty().withMessage('title is required').isLength({ max: 160 }).withMessage('title must be 160 characters or fewer'),
  body('domain').isString().withMessage('domain must be a string').trim().notEmpty().withMessage('domain is required').isLength({ max: 120 }).withMessage('domain must be 120 characters or fewer'),
  body('mode').isString().withMessage('mode must be a string').trim().isIn(['Online', 'Offline', 'Hybrid', 'Remote']).withMessage('mode must be Online, Offline, Hybrid, or Remote'),
  body('location').isString().withMessage('location must be a string').trim().notEmpty().withMessage('location is required').isLength({ max: 160 }).withMessage('location must be 160 characters or fewer'),
  body('description').optional({ values: 'falsy' }).isString().withMessage('description must be a string').isLength({ max: 5000 }).withMessage('description must be 5000 characters or fewer'),
  body('qualification').optional({ values: 'falsy' }).isString().withMessage('qualification must be a string').isLength({ max: 500 }).withMessage('qualification must be 500 characters or fewer'),
  body('stipend').optional({ values: 'falsy' }).isString().withMessage('stipend must be a string').isLength({ max: 120 }).withMessage('stipend must be 120 characters or fewer'),
  body('skills').optional({ values: 'falsy' }).custom((value) => (
    (typeof value === 'string' && value.length <= 1000)
    || (Array.isArray(value) && value.length <= 30 && value.every((item) => typeof item === 'string' && item.trim().length <= 80))
  )).withMessage('skills must be a comma-separated string or array of strings'),
  body().custom((v) => {
    const weeks = Number(v.duration_weeks ?? v.durationWeeks ?? (parseInt(v.duration, 10) || NaN));
    return Number.isInteger(weeks) && weeks > 0 && weeks <= 520;
  }).withMessage('duration_weeks must be a positive integer'),
  body().custom((v) => {
    const openings = Number(v.openings ?? 1);
    return Number.isInteger(openings) && openings > 0 && openings <= 1000;
  }).withMessage('openings must be a positive integer')
];

const applicationValidation = [
  body('internship_id').isString().withMessage('internship_id must be a string').trim().notEmpty().withMessage('internship_id is required').isLength({ max: 80 }).withMessage('internship_id must be 80 characters or fewer'),
  body('applicant_name').isString().withMessage('applicant_name must be a string').trim().isLength({ min: 2, max: 120 }).withMessage('applicant_name must be 2–120 characters'),
  body('applicant_email').isString().withMessage('applicant_email must be a string').trim().isLength({ max: 254 }).withMessage('applicant_email must be 254 characters or fewer').isEmail().withMessage('applicant_email must be a valid email'),
  body('applicant_phone').optional({ values: 'falsy' }).isString().withMessage('applicant_phone must be a string').trim().matches(/^\+[1-9]\d{0,2}[ -]?\d{7,14}$/).withMessage('applicant_phone must include a valid country code (e.g. +91 9876543210)'),
  body('current_year').optional({ values: 'falsy' }).isString().withMessage('current_year must be a string').trim().isLength({ max: 80 }).withMessage('current_year must be 80 characters or fewer'),
  body('college_name').optional({ values: 'falsy' }).isString().withMessage('college_name must be a string').trim().isLength({ min: 2, max: 200 }).withMessage('college_name must be 2–200 characters'),
  body('domain').optional({ values: 'falsy' }).isString().withMessage('domain must be a string').trim().isLength({ max: 120 }).withMessage('domain must be 120 characters or fewer'),
  body('expected_graduation').optional({ values: 'falsy' }).isString().withMessage('expected_graduation must be a string').trim().matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('expected_graduation must use YYYY-MM format'),
  body('why_join').optional({ values: 'falsy' }).isString().withMessage('why_join must be a string').trim().isLength({ min: 20, max: 2000 }).withMessage('why_join must be 20–2000 characters')
];

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: {
        message: 'Validation failed',
        details: errors.array().map(({ path, msg }) => ({ field: path, message: msg }))
      }
    });
  }
  return next();
};

function createApiRouter(limiters = createRateLimiters()) {
  const router = express.Router();

  router.post('/admin/setup', limiters.adminAuthLimiter, adminAuth.requireAdmin, adminAuth.sameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(403).json({ success: false, error: { message: 'Admin self-registration is disabled. Configure credentials through the backend environment.' } });
  });

  router.post('/admin/login', limiters.adminAuthLimiter, adminAuth.sameOrigin, [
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
    router.get(base, adminAuth.requireAdmin, applicationQueryValidation, validate, applications.list);
    router.get(`${base}/:id`, adminAuth.requireAdmin, param('id').isInt({ min: 1 }), validate, applications.get);
    router.post(base, limiters.applicationLimiter, applicationValidation, validate, applications.create);
    router.put(`${base}/:id`, adminAuth.requireAdmin, adminAuth.sameOrigin, [param('id').isInt({ min: 1 }), ...applicationValidation], validate, applications.update);
    router.delete(`${base}/:id`, adminAuth.requireAdmin, adminAuth.sameOrigin, param('id').isInt({ min: 1 }), validate, applications.remove);
  };

  router.get('/internships', internshipQueryValidation, validate, internships.list);
  router.get('/internships/:id', idParam, validate, internships.get);
  router.post('/internships', adminAuth.requireAdmin, adminAuth.sameOrigin, internshipValidation, validate, internships.create);
  router.put('/internships/:id', adminAuth.requireAdmin, adminAuth.sameOrigin, [idParam, ...internshipValidation], validate, internships.update);
  router.delete('/internships/:id', adminAuth.requireAdmin, adminAuth.sameOrigin, idParam, validate, internships.remove);
  applicationRoutes('/applications');
  return router;
}

const defaultRouter = createApiRouter();
defaultRouter.createApiRouter = createApiRouter;
module.exports = defaultRouter;
