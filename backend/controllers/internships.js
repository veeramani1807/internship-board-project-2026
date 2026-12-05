const db = require('../config/database');

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

function parseJsonArray(raw, fallback = []) {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function toApi(row) {
  if (!row) return null;
  let metadata = {};
  try { metadata = JSON.parse(row.metadata_json || '{}'); } catch (_) { /* tolerate legacy metadata */ }
  const result = {
    ...metadata,
    ...row,
    skills: row.skills ? parseJsonArray(row.skills, metadata.skills || []) : (metadata.skills || []),
    duration: metadata.duration || `${row.duration_weeks} weeks`,
    company: metadata.company || '',
    companyInitials: metadata.companyInitials || '',
    paid: metadata.paid ?? Boolean(row.stipend),
    stipendAmount: metadata.stipendAmount ?? null,
    applications_open: Boolean(row.applications_open),
    metadata_json: undefined
  };
  // Sparse SQL seed rows do not carry the optional rich-detail lists expected by the existing UI.
  for (const field of ['eligiblePrograms', 'currentYear', 'requiredSkills', 'preferredSkills', 'selectionProcess',
    'responsibilities', 'tasks', 'skillsLearn', 'tools', 'outcomes', 'applicantInstructions']) {
    if (!Array.isArray(result[field])) result[field] = [];
  }
  return result;
}

const selectColumns = `id,title,domain,mode,location,duration_weeks,skills,openings,applications_open,description,qualification,stipend,metadata_json,created_at,updated_at`;
function list(req, res) {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
  const conditions = [];
  const params = [];
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    conditions.push(`(title LIKE ? ESCAPE '\\' OR domain LIKE ? ESCAPE '\\' OR location LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\' OR skills LIKE ? ESCAPE '\\' OR metadata_json LIKE ? ESCAPE '\\')`);
    const term = `%${escapeLike(req.query.search.trim())}%`;
    params.push(term, term, term, term, term, term);
  }
  for (const field of ['domain', 'mode', 'location']) {
    if (typeof req.query[field] === 'string' && req.query[field]) {
      conditions.push(`${field} = ?`);
      params.push(req.query[field]);
    }
  }
  if (req.query.applications_open !== undefined) {
    conditions.push('applications_open = ?');
    params.push(['1', 'true'].includes(String(req.query.applications_open).toLowerCase()) ? 1 : 0);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS count FROM internships ${where}`).get(...params).count;
  const rows = db.prepare(`SELECT ${selectColumns} FROM internships ${where} ORDER BY created_at DESC, id LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit).map(toApi);
  res.json({ success: true, data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}

function get(req, res) {
  const row = db.prepare(`SELECT ${selectColumns} FROM internships WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ success: false, error: { message: 'Internship not found' } });
  return res.json({ success: true, data: toApi(row) });
}

function write(req, res, existingId) {
  const b = req.body;
  const id = existingId || b.id || require('node:crypto').randomUUID();
  const now = new Date().toISOString();
  const old = existingId ? db.prepare('SELECT * FROM internships WHERE id = ?').get(existingId) : null;
  const metadata = { ...(old ? JSON.parse(old.metadata_json || '{}') : {}), ...(b.metadata || {}) };
  const durationWeeks = Number(b.duration_weeks ?? b.durationWeeks ?? (parseInt(b.duration, 10) * (/month/i.test(b.duration || '') ? 4 : 1)));
  const skills = Array.isArray(b.skills)
    ? b.skills.map((x) => String(x).trim()).filter(Boolean)
    : (typeof b.skills === 'string' ? b.skills.split(',').map((x) => x.trim()).filter(Boolean) : []);
  const values = [id, b.title.trim(), b.domain.trim(), b.mode.trim(), b.location.trim(), durationWeeks, JSON.stringify(skills), Number(b.openings ?? 1),
    b.applications_open === false || b.applications_open === 0 ? 0 : 1, b.description || '', b.qualification || '', b.stipend || '',
    JSON.stringify(metadata), old?.created_at || now, now];
  if (old) {
    db.prepare(`UPDATE internships SET title=?,domain=?,mode=?,location=?,duration_weeks=?,skills=?,openings=?,applications_open=?,description=?,qualification=?,stipend=?,metadata_json=?,updated_at=? WHERE id=?`)
      .run(...values.slice(1, 13), now, id);
  } else {
    db.prepare(`INSERT INTO internships (${selectColumns}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...values);
  }
  return db.prepare(`SELECT ${selectColumns} FROM internships WHERE id=?`).get(id);
}

function create(req, res) { res.status(201).json({ success: true, data: toApi(write(req, res, null)) }); }
function update(req, res) {
  if (!db.prepare('SELECT id FROM internships WHERE id=?').get(req.params.id)) return res.status(404).json({ success: false, error: { message: 'Internship not found' } });
  return res.json({ success: true, data: toApi(write(req, res, req.params.id)) });
}
function remove(req, res) {
  const result = db.prepare('DELETE FROM internships WHERE id=?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ success: false, error: { message: 'Internship not found' } });
  return res.json({ success: true, data: { id: req.params.id } });
}

module.exports = { list, get, create, update, remove, toApi };
