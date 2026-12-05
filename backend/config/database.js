const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const databasePath = process.env.INTERNSHIP_DATABASE_PATH || path.join(__dirname, '..', 'database', 'internship_management.db');
fs.mkdirSync(path.dirname(databasePath), { recursive: true });
const db = new Database(databasePath);
db.pragma('foreign_keys = OFF');
db.pragma('journal_mode = WAL');
const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
db.exec(fs.readFileSync(schemaPath, 'utf8'));
// schema.sql also enables FK checks for normal use; disable during the one-time parent-table rebuild.
db.pragma('foreign_keys = OFF');

// Existing installations used a mode CHECK that excluded the official SQL's Remote records.
const internshipSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='internships'").get()?.sql || '';
if (internshipSql && !internshipSql.includes("'Remote'")) {
  db.transaction(() => {
    db.exec(`CREATE TABLE internships_migrated (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, domain TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('Online', 'Offline', 'Hybrid', 'Remote')),
      location TEXT NOT NULL, duration_weeks INTEGER NOT NULL CHECK (duration_weeks > 0),
      skills TEXT, openings INTEGER NOT NULL DEFAULT 1 CHECK (openings > 0),
      applications_open INTEGER NOT NULL DEFAULT 1 CHECK (applications_open IN (0, 1)),
      description TEXT, qualification TEXT, stipend TEXT, metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT, updated_at TEXT
    );
    INSERT INTO internships_migrated SELECT id,title,domain,mode,location,duration_weeks,skills,openings,
      applications_open,description,qualification,stipend,metadata_json,created_at,updated_at FROM internships;
    DROP TABLE internships;
    ALTER TABLE internships_migrated RENAME TO internships;`);
  })();
}

// Recreate indexes after the compatibility table migration and import repeatable sample rows.
db.exec(fs.readFileSync(schemaPath, 'utf8'));
db.exec(fs.readFileSync(path.join(__dirname, '..', 'database', 'seed.sql'), 'utf8'));
db.pragma('foreign_keys = ON');
const foreignKeyErrors = db.pragma('foreign_key_check');
if (foreignKeyErrors.length) throw new Error(`SQLite foreign key check failed: ${JSON.stringify(foreignKeyErrors)}`);

module.exports = db;
