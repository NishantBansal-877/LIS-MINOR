const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'lis.db');
const _db = new sqlite3.Database(DB_PATH);

const db = {
  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      _db.run(sql, params, function (err) {
        if (err) reject(err);
        else resolve({ lastID: this.lastID, changes: this.changes });
      });
    });
  },
  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      _db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  },
  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      _db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  },
  exec(sql) {
    return new Promise((resolve, reject) => {
      _db.exec(sql, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  },
};

async function initDB() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id  TEXT    UNIQUE NOT NULL,
      full_name   TEXT    NOT NULL,
      phone       TEXT    UNIQUE NOT NULL,
      email       TEXT,
      gender      TEXT,
      password    TEXT    NOT NULL,
      role        TEXT    NOT NULL DEFAULT 'patient',
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS reports (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id  TEXT    NOT NULL,
      test_type   TEXT    NOT NULL,
      status      TEXT    NOT NULL DEFAULT 'available',
      comments    TEXT,
      uploaded_by TEXT    NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS report_values (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id   INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      param_key   TEXT    NOT NULL,
      param_value TEXT    NOT NULL,
      param_unit  TEXT
    );
  `);

  const admin = await db.get("SELECT id FROM users WHERE role = 'admin'");
  if (!admin) {
    const hash = bcrypt.hashSync('Admin@1234', 10);
    await db.run(
      `INSERT INTO users (patient_id, full_name, phone, email, gender, password, role) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ['ADMIN-001', 'Lab Superintendent', '9999999999', 'admin@lis.local', 'male', hash, 'admin']
    );
    console.log('✅ Admin seeded — phone: 9999999999 | password: Admin@1234');
  }
  console.log('✅ Database ready');
}

module.exports = { db, initDB };
