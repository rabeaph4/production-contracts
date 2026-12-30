/**
 * نظام إدارة عقود الإنتاج — خادم Node.js محلي (يعمل على جهازك فقط)
 * يخزن كل البيانات لحظيًا في ملف قاعدة بيانات حقيقي: database.db (SQLite)
 * افتح database.db ببرنامج مجاني مثل "DB Browser for SQLite" لتصفح الجداول مباشرة.
 */
const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');

const PORT = 5050;
const DB_PATH = path.join(__dirname, 'database.db');
```[cite: 25]

### الخطوات:
1. اضغط على **أيقونة القلم (Edit)** في أعلى يمين الكود لفتح وضع التعديل.
2. عدّل **السطر رقم 11** ليصبح هكذا:
   ```javascript
   const DB_PATH = path.join(__dirname, 'data', 'database.db');

const app = express();
app.use(express.json({ limit: '100mb' }));
app.use(express.static(__dirname));

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL'); // كتابة لحظية آمنة بدون قفل الملف

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY,
      data_json TEXT NOT NULL,
      updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS films (
      id TEXT PRIMARY KEY,
      film_date TEXT,
      name TEXT
    );
    CREATE TABLE IF NOT EXISTS parties (
      row_id INTEGER PRIMARY KEY AUTOINCREMENT,
      film_id TEXT,
      party_order INTEGER,
      type TEXT,
      name TEXT,
      tax_id TEXT,
      commercial_reg TEXT,
      legal_entity TEXT,
      address TEXT,
      email TEXT,
      rep_name TEXT,
      rep_title TEXT,
      share_percent TEXT
    );
    CREATE TABLE IF NOT EXISTS ledgers (
      row_id INTEGER PRIMARY KEY AUTOINCREMENT,
      film_id TEXT,
      ledger_key TEXT,
      target REAL
    );
    CREATE TABLE IF NOT EXISTS ledger_entries (
      id TEXT PRIMARY KEY,
      film_id TEXT,
      ledger_key TEXT,
      entry_type TEXT,
      entry_date TEXT,
      amount REAL,
      currency TEXT,
      rate REAL,
      egp_value REAL,
      note TEXT,
      method TEXT
    );
    CREATE TABLE IF NOT EXISTS general_entries (
      id TEXT PRIMARY KEY,
      entry_date TEXT,
      kind TEXT,
      entry_type TEXT,
      amount REAL,
      currency TEXT,
      rate REAL,
      egp_value REAL,
      note TEXT
    );
    CREATE TABLE IF NOT EXISTS cash_balances (
      id TEXT PRIMARY KEY,
      entry_date TEXT,
      location TEXT,
      amount REAL,
      currency TEXT,
      rate REAL,
      egp_value REAL,
      note TEXT
    );
  `);
  // ترقية قواعد البيانات القديمة: إضافة عمود طريقة السداد (cash / cheque / advance)
  const cols = db.prepare("PRAGMA table_info(ledger_entries)").all().map(c => c.name);
  if (!cols.includes('method')) db.exec('ALTER TABLE ledger_entries ADD COLUMN method TEXT');
}
initDb();

const insFilm = db.prepare('INSERT INTO films (id, film_date, name) VALUES (?,?,?)');
const insParty = db.prepare(`INSERT INTO parties
  (film_id, party_order, type, name, tax_id, commercial_reg, legal_entity, address, email, rep_name, rep_title, share_percent)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
const insLedger = db.prepare('INSERT INTO ledgers (film_id, ledger_key, target) VALUES (?,?,?)');
const insEntry = db.prepare(`INSERT OR REPLACE INTO ledger_entries
  (id, film_id, ledger_key, entry_type, entry_date, amount, currency, rate, egp_value, note, method)
  VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
const insGeneral = db.prepare(`INSERT OR REPLACE INTO general_entries
  (id, entry_date, kind, entry_type, amount, currency, rate, egp_value, note)
  VALUES (?,?,?,?,?,?,?,?,?)`);
const insBalance = db.prepare(`INSERT OR REPLACE INTO cash_balances
  (id, entry_date, location, amount, currency, rate, egp_value, note)
  VALUES (?,?,?,?,?,?,?,?)`);

const clearAll = db.transaction(() => {
  db.prepare('DELETE FROM films').run();
  db.prepare('DELETE FROM parties').run();
  db.prepare('DELETE FROM ledgers').run();
  db.prepare('DELETE FROM ledger_entries').run();
  db.prepare('DELETE FROM general_entries').run();
  db.prepare('DELETE FROM cash_balances').run();
});

// يعيد بناء الجداول القابلة للتصفح من بيانات app_state فور كل حفظ (لحظيًا)
function rebuildRelationalTables(state) {
  const run = db.transaction(() => {
    clearAll();
    for (const f of (state.films || [])) {
      insFilm.run(f.id, f.date || '', f.name || '');

      (f.parties || []).forEach((p, idx) => {
        insParty.run(
          f.id, idx, p.type || '', p.name || '', p.taxId || '', p.commercialReg || '',
          p.legalEntity || '', p.address || '', p.email || '', p.repName || '', p.repTitle || '', p.sharePercent || ''
        );
      });

      const ledgers = f.ledgers || {};
      for (const key of Object.keys(ledgers)) {
        const ledger = ledgers[key] || {};
        insLedger.run(f.id, key, ledger.target || 0);
        (ledger.entries || []).forEach(e => {
          insEntry.run(e.id, f.id, key, 'actual', e.date || '', e.amount || 0, e.currency || '', e.rate || 0, e.egp || 0, e.note || '', e.method || '');
        });
        (ledger.expected || []).forEach(e => {
          insEntry.run(e.id, f.id, key, 'expected', e.date || '', e.amount || 0, e.currency || '', e.rate || 0, e.egp || 0, e.note || '', e.method || '');
        });
      }
    }

    (state.generalEntries || []).forEach(e => {
      insGeneral.run(e.id, e.date || '', e.type || '', e.entryType || 'actual', e.amount || 0, e.currency || '', e.rate || 0, e.egp || 0, e.note || '');
    });
    (state.cashBalances || []).forEach(e => {
      insBalance.run(e.id, e.date || '', e.location || '', e.amount || 0, e.currency || '', e.rate || 0, e.egp || 0, e.note || '');
    });
  });
  run();
}

// ---- API ----
app.get('/api/data', (req, res) => {
  const row = db.prepare('SELECT data_json FROM app_state WHERE id = 1').get();
  res.json(row ? JSON.parse(row.data_json) : {});
});

app.post('/api/data', (req, res) => {
  try {
    const state = req.body;
    const json = JSON.stringify(state);
    db.prepare(`
      INSERT INTO app_state (id, data_json, updated_at) VALUES (1, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at
    `).run(json);
    rebuildRelationalTables(state); // تحديث الجداول القابلة للتصفح فورًا (لحظي)
    res.json({ ok: true });
  } catch (err) {
    console.error('Save error:', err);
    res.status(500).json({ ok: false, error: String(err) });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('========================================================');
  console.log(' نظام إدارة عقود الإنتاج يعمل الآن على جهازك');
  console.log(' افتح المتصفح على: http://localhost:' + PORT);
  console.log(' ملف قاعدة البيانات: ' + DB_PATH);
  console.log(' لإيقاف البرنامج: أغلق هذه النافذة أو اضغط Ctrl+C');
  console.log('========================================================');
});
