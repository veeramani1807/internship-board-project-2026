const db = require('../config/database');

function list(req, res) {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
  const conditions = [];
  const params = [];
  for (const key of ['internship_id', 'applicant_email', 'domain']) {
    if (req.query[key]) { conditions.push(`${key} = ?`); params.push(req.query[key]); }
  }
  if (req.query.search) { conditions.push('(applicant_name LIKE ? OR applicant_email LIKE ? OR college_name LIKE ?)'); const term = `%${req.query.search}%`; params.push(term, term, term); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS count FROM applications ${where}`).get(...params).count;
  const data = db.prepare(`SELECT * FROM applications ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...params, limit, (page - 1) * limit);
  res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}
function get(req, res) {
  const row = db.prepare('SELECT * FROM applications WHERE id=?').get(req.params.id);
  if (!row) return res.status(404).json({ success: false, error: { message: 'Application not found' } });
  return res.json({ success: true, data: row });
}
function create(req, res) {
  const b = req.body;
  const result = db.prepare(`INSERT INTO applications (internship_id,applicant_name,applicant_email,applicant_phone,current_year,college_name,domain,expected_graduation,why_join)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(b.internship_id, b.applicant_name.trim(), b.applicant_email.trim().toLowerCase(), b.applicant_phone || null, b.current_year || null, b.college_name || null, b.domain || null, b.expected_graduation || null, b.why_join || null);
  return res.status(201).json({ success: true, data: db.prepare('SELECT * FROM applications WHERE id=?').get(result.lastInsertRowid) });
}
function update(req, res) {
  const found = db.prepare('SELECT id FROM applications WHERE id=?').get(req.params.id);
  if (!found) return res.status(404).json({ success: false, error: { message: 'Application not found' } });
  const b = req.body;
  db.prepare(`UPDATE applications SET internship_id=?,applicant_name=?,applicant_email=?,applicant_phone=?,current_year=?,college_name=?,domain=?,expected_graduation=?,why_join=? WHERE id=?`)
    .run(b.internship_id, b.applicant_name.trim(), b.applicant_email.trim().toLowerCase(), b.applicant_phone || null, b.current_year || null, b.college_name || null, b.domain || null, b.expected_graduation || null, b.why_join || null, req.params.id);
  return res.json({ success: true, data: db.prepare('SELECT * FROM applications WHERE id=?').get(req.params.id) });
}
function remove(req, res) {
  const result = db.prepare('DELETE FROM applications WHERE id=?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ success: false, error: { message: 'Application not found' } });
  return res.json({ success: true, data: { id: Number(req.params.id) } });
}
module.exports = { list, get, create, update, remove };
