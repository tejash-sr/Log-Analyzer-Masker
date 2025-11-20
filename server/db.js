// db.js - persistence layer using sqlite3
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'ai_bug_tracker.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) console.error('Database connection error:', err.message);
  else console.log('Connected to SQLite database');
});

function init() {
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS uploads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        filename TEXT,
        size INTEGER,
        sha256 TEXT UNIQUE,
        sanitized_hash TEXT,
        raw_text TEXT,
        sanitized_text TEXT,
        redaction_json TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Migration: Add raw_text column if it doesn't exist
    db.run(`PRAGMA table_info(uploads)`, (err, rows) => {
      if (!err && rows) {
        const hasRawText = rows.some(col => col.name === 'raw_text');
        if (!hasRawText) {
          console.log('Migrating database: Adding raw_text column...');
          db.run(`ALTER TABLE uploads ADD COLUMN raw_text TEXT`, (err) => {
            if (!err) console.log('✓ Migration complete: raw_text column added');
            else if (err.message.includes('already')) console.log('Column already exists');
            else console.error('Migration error:', err.message);
          });
        }
      }
    });
  });
}

function getUploadBySha(sha) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM uploads WHERE sha256 = ?', [sha], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function getUploadById(id) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM uploads WHERE id = ?', [id], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function getUploadBySanitizedHash(sanitized_hash) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM uploads WHERE sanitized_hash = ?', [sanitized_hash], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function createUpload({ filename, size, sha256, sanitized_hash, raw_text, sanitized_text, redaction_json }) {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT OR IGNORE INTO uploads (filename,size,sha256,sanitized_hash,raw_text,sanitized_text,redaction_json) 
       VALUES (?,?,?,?,?,?,?)`,
      [filename, size, sha256, sanitized_hash, raw_text, sanitized_text, JSON.stringify(redaction_json)],
      function(err) {
        if (err) reject(err);
        else {
          db.get('SELECT * FROM uploads WHERE sha256 = ?', [sha256], (err, row) => {
            if (err) reject(err);
            else resolve(row);
          });
        }
      }
    );
  });
}

function getAllUploads() {
  return new Promise((resolve, reject) => {
    db.all(
      'SELECT * FROM uploads ORDER BY created_at DESC',
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows || []);
      }
    );
  });
}

function deleteUpload(id) {
  return new Promise((resolve, reject) => {
    db.run('DELETE FROM uploads WHERE id = ?', [id], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

module.exports = { 
  init, 
  getUploadBySha,
  getUploadById,
  createUpload, 
  getUploadBySanitizedHash, 
  getAllUploads,
  deleteUpload
};
