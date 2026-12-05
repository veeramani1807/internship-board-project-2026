function notFound(req, res) {
  res.status(404).json({ success: false, error: { message: 'Route not found' } });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: { message: 'Request body must be valid JSON' } });
  }
  if (error.code === 'SQLITE_CONSTRAINT_UNIQUE' || error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
    return res.status(409).json({ success: false, error: { message: 'A record with these unique values already exists' } });
  }
  if (error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    return res.status(400).json({ success: false, error: { message: 'The referenced internship does not exist' } });
  }
  console.error(error);
  return res.status(500).json({ success: false, error: { message: 'Internal server error' } });
}

module.exports = { notFound, errorHandler };
