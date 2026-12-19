const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");
const { neon } = require("@neondatabase/serverless");

const app = express();


app.use(cors());
app.use(express.json());

/*
========================================
DATABASE
========================================
*/

// مهم جدًا:
// server.js موجود داخل مجلد server
// وقاعدة البيانات موجودة في المجلد الرئيسي
//
// AbuAlKhairSystem
// ├── abuAlkhair.db
// └── server
//     └── server.js

const sourceDbPath = path.join(__dirname, "..", "abuAlkhair.db");
const dbPath = path.join("/tmp", "abuAlkhair.db");

if (!fs.existsSync(dbPath) && fs.existsSync(sourceDbPath)) {
  fs.copyFileSync(sourceDbPath, dbPath);
}

console.log("Database:", dbPath);

let db = new Database(dbPath);

db.pragma("foreign_keys = ON");

/*
========================================
CREATE TABLES
========================================
*/

db.exec(`
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    serial_number TEXT,
    purchase_price REAL DEFAULT 0,
    sale_price REAL DEFAULT 0,
    warranty_months INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT NOT NULL UNIQUE,
    customer_id INTEGER,
    total REAL DEFAULT 0,
    payment_method TEXT,
    sale_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id)
      REFERENCES customers(id)
  );

  CREATE TABLE IF NOT EXISTS sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL,
    product_id INTEGER,
    product_name TEXT NOT NULL,
    serial_number TEXT,
    quantity INTEGER DEFAULT 1,
    price REAL DEFAULT 0,
    warranty_months INTEGER DEFAULT 0,
    warranty_end TEXT,
    FOREIGN KEY (sale_id)
      REFERENCES sales(id)
      ON DELETE CASCADE,
    FOREIGN KEY (product_id)
      REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER,
    device_type TEXT NOT NULL,
    model TEXT,
    serial_number TEXT,
    status TEXT NOT NULL DEFAULT 'داخل المحل',
    received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    delivered_at TEXT,
    notes TEXT,
    label_number TEXT,
    FOREIGN KEY (customer_id)
      REFERENCES customers(id)
  );

  CREATE TABLE IF NOT EXISTS controllers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER,
    controller_type TEXT NOT NULL,
    model TEXT,
    serial_number TEXT,
    status TEXT NOT NULL DEFAULT 'داخل المحل',
    received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    delivered_at TEXT,
    notes TEXT,
    label_number TEXT,
    FOREIGN KEY (customer_id)
      REFERENCES customers(id)
  );

  CREATE TABLE IF NOT EXISTS returns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER,
    product_id INTEGER,
    customer_id INTEGER,
    reason TEXT,
    return_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes TEXT,
    FOREIGN KEY (sale_id)
      REFERENCES sales(id),
    FOREIGN KEY (product_id)
      REFERENCES products(id),
    FOREIGN KEY (customer_id)
      REFERENCES customers(id)
  );

  CREATE TABLE IF NOT EXISTS movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_type TEXT NOT NULL,
    record_id INTEGER NOT NULL,
    customer_id INTEGER,
    action TEXT NOT NULL,
    status TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id)
      REFERENCES customers(id)
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL DEFAULT 'admin',
    password TEXT NOT NULL DEFAULT '4321',
    shop_name TEXT NOT NULL DEFAULT 'ABU AL-KHAIR GAMING SHOP',
    language TEXT NOT NULL DEFAULT 'ar',
    theme TEXT NOT NULL DEFAULT 'dark',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  INSERT OR IGNORE INTO app_settings (id) VALUES (1);
`);

/*
========================================
HELPER
========================================
*/

function getColumns(tableName) {
  return db
    .prepare(`PRAGMA table_info(${tableName})`)
    .all()
    .map((column) => column.name);
}

/*
========================================
MIGRATIONS
========================================
*/

// DEVICES

let deviceColumns = getColumns("devices");

if (!deviceColumns.includes("label_number")) {
  db.exec(`
    ALTER TABLE devices
    ADD COLUMN label_number TEXT
  `);
}

// CONTROLLERS

let controllerColumns = getColumns("controllers");

if (!controllerColumns.includes("quantity")) {
  db.exec(`
    ALTER TABLE controllers
    ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1
  `);
}

if (!controllerColumns.includes("condition")) {
  db.exec(`
    ALTER TABLE controllers
    ADD COLUMN condition TEXT NOT NULL DEFAULT 'Original'
  `);
}

if (!controllerColumns.includes("repair_cost")) {
  db.exec(`
    ALTER TABLE controllers
    ADD COLUMN repair_cost REAL NOT NULL DEFAULT 0
  `);
}

if (!controllerColumns.includes("label_number")) {
  db.exec(`
    ALTER TABLE controllers
    ADD COLUMN label_number TEXT
  `);
}

// SALE ITEMS

let saleItemColumns = getColumns("sale_items");

if (!saleItemColumns.includes("serial_number")) {
  db.exec(`
    ALTER TABLE sale_items
    ADD COLUMN serial_number TEXT
  `);
}

/*
========================================
LABEL NUMBER
========================================
*/

function createLabelNumber(type) {
  const prefix =
    type === "controller"
      ? "C"
      : "D";

  while (true) {
    const randomNumber =
      Math.floor(
        100000 +
        Math.random() * 900000
      );

    const number =
      `${prefix}-${randomNumber}`;

    const deviceExists =
      db
        .prepare(`
          SELECT id
          FROM devices
          WHERE label_number = ?
        `)
        .get(number);

    const controllerExists =
      db
        .prepare(`
          SELECT id
          FROM controllers
          WHERE label_number = ?
        `)
        .get(number);

    if (
      !deviceExists &&
      !controllerExists
    ) {
      return number;
    }
  }
}

/*
========================================
GENERATE OLD LABELS
========================================
*/

const oldDevices = db
  .prepare(`
    SELECT id
    FROM devices
    WHERE label_number IS NULL
       OR label_number = ''
  `)
  .all();

const updateDeviceLabel =
  db.prepare(`
    UPDATE devices
    SET label_number = ?
    WHERE id = ?
  `);

for (const device of oldDevices) {
  updateDeviceLabel.run(
    createLabelNumber("device"),
    device.id
  );
}

const oldControllers = db
  .prepare(`
    SELECT id
    FROM controllers
    WHERE label_number IS NULL
       OR label_number = ''
  `)
  .all();

const updateControllerLabel =
  db.prepare(`
    UPDATE controllers
    SET label_number = ?
    WHERE id = ?
  `);

for (const controller of oldControllers) {
  updateControllerLabel.run(
    createLabelNumber("controller"),
    controller.id
  );
}

/*
========================================
MOVEMENT
========================================
*/

function recordMovement({
  record_type,
  record_id,
  customer_id,
  action,
  status,
  notes,
}) {
  db.prepare(`
    INSERT INTO movements
    (
      record_type,
      record_id,
      customer_id,
      action,
      status,
      notes
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    record_type,
    record_id,
    customer_id || null,
    action,
    status || "",
    notes || ""
  );
}

function getMovementAction(
  oldStatus,
  newStatus
) {
  if (newStatus === "تم التسليم") {
    return "تسليم";
  }

  if (oldStatus !== newStatus) {
    return `تغيير الحالة إلى ${newStatus}`;
  }

  return "تحديث البيانات";
}

/*
========================================
VERCEL / NEON PERSISTENCE
========================================
*/


function ensureSharedColumns() {
  // Columns required for reliable customer display even when a legacy row
  // has a missing/broken foreign-key reference.
  let cols = getColumns("devices");
  if (!cols.includes("customer_name_snapshot")) {
    db.exec(`ALTER TABLE devices ADD COLUMN customer_name_snapshot TEXT`);
  }
  if (!cols.includes("customer_phone_snapshot")) {
    db.exec(`ALTER TABLE devices ADD COLUMN customer_phone_snapshot TEXT`);
  }

  cols = getColumns("controllers");
  if (!cols.includes("customer_name_snapshot")) {
    db.exec(`ALTER TABLE controllers ADD COLUMN customer_name_snapshot TEXT`);
  }
  if (!cols.includes("customer_phone_snapshot")) {
    db.exec(`ALTER TABLE controllers ADD COLUMN customer_phone_snapshot TEXT`);
  }
}

function ensureSharedAccount() {
  // Keep the existing credentials exactly as they are. This function only
  // creates the settings row/schema when missing; it must never silently reset
  // a username or password during startup or deployment.
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL DEFAULT 'admin',
      password TEXT NOT NULL DEFAULT '4321',
      shop_name TEXT NOT NULL DEFAULT 'ABU AL-KHAIR GAMING SHOP',
      language TEXT NOT NULL DEFAULT 'ar',
      theme TEXT NOT NULL DEFAULT 'dark',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    INSERT OR IGNORE INTO app_settings (id) VALUES (1);
  `);
}

// Same connection order as the shared Postgres store, so the SQLite snapshot is
// saved to the database the app is actually connected to.
function blobUrl() {
  const host = String(process.env.PGHOST || process.env.POSTGRES_HOST || "").trim();
  const user = String(process.env.PGUSER || process.env.POSTGRES_USER || "").trim();
  const password = String(process.env.PGPASSWORD || process.env.POSTGRES_PASSWORD || "").trim();
  const database = String(process.env.PGDATABASE || process.env.POSTGRES_DATABASE || "neondb").trim();
  const port = String(process.env.PGPORT || "5432").trim();
  if (host && user && password) {
    const hostWithPort = /:\d+$/.test(host) ? host : `${host}:${port}`;
    return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${hostWithPort}/${encodeURIComponent(database)}?sslmode=require`;
  }
  return ["POSTGRES_URL", "POSTGRES_URL_NON_POOLING", "POSTGRES_PRISMA_URL", "DATABASE_URL", "NEON_DATABASE_URL"]
    .map((name) => String(process.env[name] || "").trim())
    .find(Boolean) || "";
}

async function hydrateDatabase() {
  const databaseUrl =
    blobUrl() ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    '';

  if (!databaseUrl) {
    ensureSharedColumns();
    ensureSharedAccount();
    return;
  }

  const sql = neon(databaseUrl);
  await sql`CREATE TABLE IF NOT EXISTS app_state (id integer primary key, db_data text NOT NULL)`;
  const rows = await sql`SELECT db_data FROM app_state WHERE id = 1 LIMIT 1`;

  // Always start from the remote snapshot when one exists.
  if (rows.length && rows[0].db_data) {
    const tmpPath = `${dbPath}.remote`;
    fs.writeFileSync(tmpPath, Buffer.from(rows[0].db_data, "base64"));
    db.close();
    fs.renameSync(tmpPath, dbPath);
    db = new Database(dbPath);
    db.pragma("foreign_keys = ON");
  }

  // Make sure the current schema exists after hydration.
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL DEFAULT 'admin',
      password TEXT NOT NULL DEFAULT '4321',
      shop_name TEXT NOT NULL DEFAULT 'ABU AL-KHAIR GAMING SHOP',
      language TEXT NOT NULL DEFAULT 'ar',
      theme TEXT NOT NULL DEFAULT 'dark',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    INSERT OR IGNORE INTO app_settings (id) VALUES (1);
  `);
  ensureSharedColumns();
  ensureSharedAccount();

  // IMPORTANT: A previous release could create an empty remote snapshot.
  // If that happens on a fresh/shared deployment, seed it from the bundled
  // starter database so customers/devices that ship with the project are
  // not silently lost. Only seed when the remote copy is actually empty.
  const remoteCounts = {
    customers: Number(db.prepare(`SELECT COUNT(*) AS count FROM customers`).get().count || 0),
    devices: Number(db.prepare(`SELECT COUNT(*) AS count FROM devices`).get().count || 0),
    controllers: Number(db.prepare(`SELECT COUNT(*) AS count FROM controllers`).get().count || 0),
  };

  if (remoteCounts.customers === 0 && remoteCounts.devices === 0 && remoteCounts.controllers === 0 && fs.existsSync(sourceDbPath)) {
    try {
      const seed = new Database(sourceDbPath, { readonly: true });
      const seedCustomers = seed.prepare(`SELECT * FROM customers ORDER BY id`).all();
      const seedDevices = seed.prepare(`SELECT * FROM devices ORDER BY id`).all();
      const seedControllers = seed.prepare(`SELECT * FROM controllers ORDER BY id`).all();
      seed.close();

      const copyCustomer = db.prepare(`INSERT OR IGNORE INTO customers (id, name, phone, notes, created_at) VALUES (?, ?, ?, ?, ?)`);
      const copyDevice = db.prepare(`INSERT OR IGNORE INTO devices (id, customer_id, device_type, model, serial_number, status, received_at, delivered_at, notes, label_number, customer_name_snapshot, customer_phone_snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      const deviceCols = new Set(getColumns('devices'));
      const copyController = db.prepare(`INSERT OR IGNORE INTO controllers (id, customer_id, controller_type, model, serial_number, status, received_at, delivered_at, notes, label_number, quantity, condition, repair_cost, customer_name_snapshot, customer_phone_snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      const controllerCols = new Set(getColumns('controllers'));

      const tx = db.transaction(() => {
        for (const c of seedCustomers) {
          copyCustomer.run(Number(c.id), c.name || '', c.phone || '', c.notes || '', c.created_at || new Date().toISOString());
        }
        for (const d of seedDevices) {
          const customer = seedCustomers.find(c => Number(c.id) === Number(d.customer_id));
          if (!customer || !d.device_type) continue;
          copyDevice.run(Number(d.id), Number(d.customer_id), d.device_type, d.model || '', d.serial_number || '', d.status || 'داخل المحل', d.received_at || new Date().toISOString(), d.delivered_at || null, d.notes || '', d.label_number || null, customer.name || null, customer.phone || null);
        }
        if (controllerCols.has('customer_name_snapshot')) {
          for (const c of seedControllers) {
            const customer = seedCustomers.find(x => Number(x.id) === Number(c.customer_id));
            if (!customer || !c.controller_type) continue;
            copyController.run(Number(c.id), Number(c.customer_id), c.controller_type, c.model || '', c.serial_number || '', c.status || 'داخل المحل', c.received_at || new Date().toISOString(), c.delivered_at || null, c.notes || '', c.label_number || null, Number(c.quantity || 1), c.condition || 'Original', Number(c.repair_cost || 0), customer.name || null, customer.phone || null);
          }
        }
      });
      tx();
    } catch (seedError) {
      console.error('Starter DB seed skipped:', seedError);
    }
  }

  cleanupKnownDemoData();

  // Backfill customer snapshots for any existing device/controller rows.
  db.exec(`
    UPDATE devices
    SET customer_name_snapshot = (SELECT name FROM customers WHERE customers.id = devices.customer_id),
        customer_phone_snapshot = (SELECT phone FROM customers WHERE customers.id = devices.customer_id)
    WHERE customer_id IS NOT NULL;

    UPDATE controllers
    SET customer_name_snapshot = (SELECT name FROM customers WHERE customers.id = controllers.customer_id),
        customer_phone_snapshot = (SELECT phone FROM customers WHERE customers.id = controllers.customer_id)
    WHERE customer_id IS NOT NULL;
  `);

  await persistDatabase();
}

async function persistDatabase() {
  if (!blobUrl()) return;
  const sql = neon(blobUrl());
  const data = fs.readFileSync(dbPath).toString("base64");
  await sql`CREATE TABLE IF NOT EXISTS app_state (id integer primary key, db_data text NOT NULL)`;
  await sql`
    INSERT INTO app_state (id, db_data) VALUES (1, ${data})
    ON CONFLICT (id) DO UPDATE SET db_data = EXCLUDED.db_data
  `;
}

/*
========================================
SHARED REMOTE MUTATION HELPERS
========================================
*/

// Vercel Functions can run in different warm instances, each with its own
// /tmp SQLite file. For destructive actions we therefore mutate the latest
// Neon snapshot directly, then refresh this instance from that snapshot.
// This prevents a device ID shown by one instance from becoming "not found"
// when DELETE lands on another instance with an older local copy.
async function mutateLatestSharedSqlite(mutator) {
  if (!blobUrl()) return { usedRemote: false, changed: false };

  const sql = neon(blobUrl());
  await sql`CREATE TABLE IF NOT EXISTS app_state (id integer primary key, db_data text NOT NULL)`;
  const rows = await sql`SELECT db_data FROM app_state WHERE id = 1 LIMIT 1`;
  if (!rows.length || !rows[0].db_data) return { usedRemote: true, changed: false };

  const tempPath = `${dbPath}.mutation-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tempPath, Buffer.from(rows[0].db_data, 'base64'));
  let remoteDb;
  try {
    remoteDb = new Database(tempPath);
    remoteDb.pragma('foreign_keys = ON');
    const result = mutator(remoteDb);
    if (!result || !result.changed) {
      return { usedRemote: true, changed: false, value: result?.value };
    }

    const data = fs.readFileSync(tempPath).toString('base64');
    await sql`
      UPDATE app_state
      SET db_data = ${data}
      WHERE id = 1
    `;

    remoteDb.close();
    remoteDb = null;

    // Make this warm function use the exact committed shared snapshot.
    try { db.close(); } catch {}
    fs.copyFileSync(tempPath, dbPath);
    db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    return { usedRemote: true, changed: true, value: result.value };
  } finally {
    try { if (remoteDb) remoteDb.close(); } catch {}
    try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
  }
}


function cleanupKnownDemoData() {
  try {
    const customers = db.prepare(`SELECT id, name, phone FROM customers ORDER BY id`).all();
    const customerSignature = customers.length === 2 &&
      customers.some(c => c.id === 1 && c.name === 'HR BODY' && c.phone === '01070437481') &&
      customers.some(c => c.id === 2 && c.name === 'HR' && c.phone === '0127296979');
    const deviceCount = Number(db.prepare(`SELECT COUNT(*) AS count FROM devices`).get().count || 0);
    const salesCount = Number(db.prepare(`SELECT COUNT(*) AS count FROM sales`).get().count || 0);
    const controllerCount = Number(db.prepare(`SELECT COUNT(*) AS count FROM controllers`).get().count || 0);

    // The shipped project contained a small demo dataset. Remove it only when
    // the database exactly matches that known demo signature, so real user data
    // is never wiped by this migration.
    if (customerSignature && deviceCount === 1 && salesCount === 2 && controllerCount === 0) {
      const tx = db.transaction(() => {
        db.exec(`DELETE FROM movements; DELETE FROM sale_items; DELETE FROM returns; DELETE FROM sales; DELETE FROM devices; DELETE FROM controllers; DELETE FROM customers; DELETE FROM products;`);
      });
      tx();
      console.log('Removed bundled demo dataset');
    }
  } catch (error) {
    console.warn('Demo cleanup skipped:', error);
  }
}

async function refreshSharedDatabase() {
  if (!blobUrl()) return;
  const sql = neon(blobUrl());
  const rows = await sql`SELECT db_data FROM app_state WHERE id = 1 LIMIT 1`;
  if (!rows.length || !rows[0].db_data) return;

  const incoming = Buffer.from(rows[0].db_data, 'base64');
  const current = fs.existsSync(dbPath) ? fs.readFileSync(dbPath) : null;
  if (current && Buffer.compare(current, incoming) === 0) return;

  const tmpPath = `${dbPath}.refresh-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, incoming);
  try {
    db.close();
    fs.renameSync(tmpPath, dbPath);
    db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    db.exec(`INSERT OR IGNORE INTO app_settings (id) VALUES (1);`);
    ensureSharedColumns();
    ensureSharedAccount();
  } catch (error) {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    throw error;
  }
}

const databaseReady = hydrateDatabase().catch((error) => {
  console.error("Database initialization error:", error);
  throw error;
});

app.use(async (req, res, next) => {
  try {
    await databaseReady;
    await refreshSharedDatabase();
    next();
  } catch (error) {
    console.error("Shared database refresh error:", error);
    res.status(500).json({ message: "تعذر تشغيل قاعدة البيانات المشتركة" });
  }
});

app.use((req, res, next) => {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return next();

  // Vercel does not wait for an async replacement of res.json(). The previous
  // implementation could therefore return the HTTP response before the
  // shared Neon snapshot was written, which made a freshly-added device
  // disappear from the next DELETE/PUT invocation. Delay the actual response
  // end until the shared snapshot has been persisted.
  const originalEnd = res.end.bind(res);
  let persistenceStarted = false;
  let persistencePromise = null;

  const ensurePersistence = () => {
    if (res.statusCode >= 400) return Promise.resolve();
    if (!persistenceStarted) {
      persistenceStarted = true;
      persistencePromise = persistDatabase().catch((error) => {
        console.error("Database save error:", error);
      });
    }
    return persistencePromise;
  };

  res.end = function patchedEnd(chunk, encoding, callback) {
    if (persistenceStarted || res.statusCode >= 400) {
      return originalEnd(chunk, encoding, callback);
    }

    persistenceStarted = true;
    persistencePromise = persistDatabase().catch((error) => {
      console.error("Database save error:", error);
    });

    persistencePromise.finally(() => {
      try {
        originalEnd(chunk, encoding, callback);
      } catch (error) {
        console.error("Response end error:", error);
      }
    });

    return res;
  };

  // Expose a reliable explicit hook for handlers that need to force the
  // snapshot to be committed before continuing.
  res.persistSharedDatabase = ensurePersistence;
  next();
});

const sharedStore = (() => {
  // Vercel/Neon can expose either a complete connection string or the
  // individual POSTGRES_* / PG* variables. Resolve all supported forms and
  // probe them in order so one stale/extra variable cannot break production.
  const getCandidates = () => {
    const candidates = [];
    const push = (name, value) => {
      const v = String(value || '').trim();
      if (v && !candidates.some((x) => x.value === v)) candidates.push({ name, value: v });
    };

    // Vercel's current Neon integration can expose both a complete URL and
    // the individual POSTGRES_* variables. Prefer the explicit host/user/
    // password/database tuple when it exists: it is the authoritative set
    // created by the Neon integration and prevents a stale POSTGRES_URL from
    // silently sending the app to an older database.
    const host = String(process.env.PGHOST || process.env.POSTGRES_HOST || '').trim();
    const user = String(process.env.PGUSER || process.env.POSTGRES_USER || '').trim();
    const password = String(process.env.PGPASSWORD || process.env.POSTGRES_PASSWORD || '').trim();
    const database = String(process.env.PGDATABASE || process.env.POSTGRES_DATABASE || 'neondb').trim();
    const port = String(process.env.PGPORT || '5432').trim();

    if (host && user && password) {
      const hostWithPort = /:\d+$/.test(host) ? host : `${host}:${port}`;
      push('POSTGRES_* / PG*', `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${hostWithPort}/${encodeURIComponent(database)}?sslmode=require`);
    }

    // Complete connection strings remain supported as fallbacks.
    push('POSTGRES_URL', process.env.POSTGRES_URL);
    push('POSTGRES_URL_NON_POOLING', process.env.POSTGRES_URL_NON_POOLING);
    push('POSTGRES_PRISMA_URL', process.env.POSTGRES_PRISMA_URL);
    push('DATABASE_URL', blobUrl());
    push('NEON_DATABASE_URL', process.env.NEON_DATABASE_URL);

    return candidates;
  };

  let activeCandidate = null;
  const getUrl = () => activeCandidate?.value || getCandidates()[0]?.value || '';
  const getSource = () => activeCandidate?.name || getCandidates()[0]?.name || null;
  const configured = () => getCandidates().length > 0;
  let readyPromise = null;
  const sqlClient = () => {
    const url = getUrl();
    if (!url) throw new Error('No supported Postgres connection is configured');
    return neon(url);
  };
  const normalize = (v) => String(v || '').trim().toLowerCase().normalize('NFKC')
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0)-0x0660))
    .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0)-0x06F0))
    .replace(/[\s\-–—()_.+]/g, '');

  async function ready() {
    if (!getCandidates().length) return false;
    if (!readyPromise) {
      readyPromise = (async () => {
        let sql = null;
        let lastError = null;
        for (const candidate of getCandidates()) {
          try {
            const candidateSql = neon(candidate.value);
            await candidateSql`SELECT 1 AS ok`;
            activeCandidate = candidate;
            sql = candidateSql;
            break;
          } catch (error) {
            lastError = error;
          }
        }
        if (!sql) {
          const message = lastError?.message || 'No database connection succeeded';
          throw new Error(`Unable to connect to configured Postgres: ${message}`);
        }

        await sql`CREATE TABLE IF NOT EXISTS shared_settings (
          id integer PRIMARY KEY,
          username text NOT NULL DEFAULT 'admin',
          password text NOT NULL DEFAULT '4321',
          shop_name text NOT NULL DEFAULT 'ABU AL-KHAIR GAMING SHOP',
          language text NOT NULL DEFAULT 'ar',
          theme text NOT NULL DEFAULT 'dark',
          credential_state text NOT NULL DEFAULT 'bootstrap',
          updated_at timestamptz NOT NULL DEFAULT now()
        )`;
        // Upgrade databases created by earlier releases.
        await sql`ALTER TABLE shared_settings ADD COLUMN IF NOT EXISTS credential_state text NOT NULL DEFAULT 'bootstrap'`;

        // Keep the starter credentials authoritative until the owner explicitly
        // changes them from inside the Settings page. Older builds used a
        // separate starter_locked flag; that flag could become true even when
        // the owner had never successfully changed the account, which made a
        // fresh Neon database reject admin/4321 forever. credential_state is now
        // the single source of truth: "bootstrap" means admin/4321, while
        // "custom" is written only by the authenticated account-change/reset
        // flow.
        await sql`
          INSERT INTO shared_settings(id)
          VALUES (1)
          ON CONFLICT(id) DO NOTHING
        `;

        await sql`
          UPDATE shared_settings
          SET username='admin',
              password='4321',
              credential_state='bootstrap',
              updated_at=now()
          WHERE id=1 AND COALESCE(credential_state,'bootstrap')='bootstrap'
        `;

        // If this is a genuinely new row, also copy the non-credential
        // preferences from the bundled SQLite snapshot. This does not affect
        // an account already marked custom.
        try {
          const localSettings = db.prepare(
            `SELECT username, password, shop_name, language, theme
             FROM app_settings WHERE id = 1`
          ).get();

          if (localSettings) {
            await sql`
              UPDATE shared_settings
              SET shop_name=${String(localSettings.shop_name || 'ABU AL-KHAIR GAMING SHOP')},
                  language=${String(localSettings.language || 'ar')},
                  theme=${String(localSettings.theme || 'dark')},
                  updated_at=now()
              WHERE id=1
                AND COALESCE(credential_state,'bootstrap')='bootstrap'
            `;
          }
        } catch (seedSettingsError) {
          console.warn('Shared settings preference seed skipped:', seedSettingsError?.message || seedSettingsError);
        }

        await sql`CREATE TABLE IF NOT EXISTS shared_customers (
          id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
          name text NOT NULL,
          phone text NOT NULL,
          notes text NOT NULL DEFAULT '',
          created_at timestamptz NOT NULL DEFAULT now()
        )`;
        await sql`CREATE TABLE IF NOT EXISTS shared_devices (
          id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
          customer_id bigint REFERENCES shared_customers(id) ON DELETE RESTRICT,
          device_type text NOT NULL,
          model text NOT NULL DEFAULT '',
          serial_number text NOT NULL DEFAULT '',
          status text NOT NULL DEFAULT 'داخل المحل',
          received_at timestamptz NOT NULL DEFAULT now(),
          delivered_at timestamptz,
          notes text NOT NULL DEFAULT '',
          label_number text UNIQUE,
          customer_name_snapshot text NOT NULL DEFAULT '',
          customer_phone_snapshot text NOT NULL DEFAULT ''
        )`;
        await sql`CREATE TABLE IF NOT EXISTS shared_controllers (
          id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
          customer_id bigint REFERENCES shared_customers(id) ON DELETE RESTRICT,
          controller_type text NOT NULL,
          model text NOT NULL DEFAULT '',
          quantity integer NOT NULL DEFAULT 1,
          condition text NOT NULL DEFAULT 'Original',
          repair_cost numeric NOT NULL DEFAULT 0,
          status text NOT NULL DEFAULT 'داخل المحل',
          received_at timestamptz NOT NULL DEFAULT now(),
          delivered_at timestamptz,
          notes text NOT NULL DEFAULT '',
          label_number text UNIQUE,
          customer_name_snapshot text NOT NULL DEFAULT '',
          customer_phone_snapshot text NOT NULL DEFAULT ''
        )`;
        await sql`CREATE INDEX IF NOT EXISTS shared_devices_customer_idx ON shared_devices(customer_id)`;
        await sql`CREATE INDEX IF NOT EXISTS shared_devices_label_idx ON shared_devices(label_number)`;
        await sql`CREATE INDEX IF NOT EXISTS shared_devices_serial_idx ON shared_devices(serial_number)`;
        await sql`CREATE INDEX IF NOT EXISTS shared_customers_phone_idx ON shared_customers(phone)`;
        await sql`CREATE INDEX IF NOT EXISTS shared_customers_name_idx ON shared_customers(name)`;

        // On first use, import the previous snapshot if one exists.
        const existing = await sql`SELECT COUNT(*)::int AS count FROM shared_customers`;
        if (Number(existing[0]?.count || 0) === 0) {
          try {
            const legacyRows = await sql`SELECT db_data FROM app_state WHERE id=1 LIMIT 1`;
            if (legacyRows.length && legacyRows[0].db_data) {
              const legacyPath = `${dbPath}.legacy-import-${process.pid}-${Date.now()}`;
              fs.writeFileSync(legacyPath, Buffer.from(legacyRows[0].db_data, 'base64'));
              let legacyDb;
              try {
                legacyDb = new Database(legacyPath, { readonly: true });
                const legacyCustomers = legacyDb.prepare(`SELECT id,name,phone,notes,created_at FROM customers ORDER BY id`).all();
                const legacyDevices = legacyDb.prepare(`SELECT id,customer_id,device_type,model,serial_number,status,received_at,delivered_at,notes,label_number FROM devices ORDER BY id`).all();
                const idMap = new Map();
                for (const c of legacyCustomers) {
                  const row = (await sql`INSERT INTO shared_customers(name,phone,notes) VALUES(${String(c.name||'')},${String(c.phone||'')},${String(c.notes||'')}) RETURNING id`)[0];
                  idMap.set(Number(c.id), Number(row.id));
                }
                for (const d of legacyDevices) {
                  const cid = idMap.get(Number(d.customer_id));
                  if (!cid || !d.device_type) continue;
                  await sql`INSERT INTO shared_devices(customer_id,device_type,model,serial_number,status,received_at,delivered_at,notes,label_number,customer_name_snapshot,customer_phone_snapshot)
                    VALUES(${cid},${String(d.device_type)},${String(d.model||'')},${String(d.serial_number||'')},${String(d.status||'داخل المحل')},COALESCE(${d.received_at||null},now()),${d.delivered_at||null},${String(d.notes||'')},${d.label_number||null},'', '')
                    ON CONFLICT (label_number) DO NOTHING`;
                }
              } finally {
                try { if (legacyDb) legacyDb.close(); } catch {}
                try { fs.unlinkSync(legacyPath); } catch {}
              }
            }
          } catch (migrationError) {
            console.warn('Legacy app_state migration skipped:', migrationError?.message || migrationError);
          }
        }
      })().catch((e) => { readyPromise=null; throw e; });
    }
    await readyPromise;
    return true;
  }

  async function customers() {
    const sql=sqlClient();
    return sql`SELECT id,name,phone,notes,created_at FROM shared_customers ORDER BY id DESC`;
  }
  async function resolveCustomer(body) {
    const sql=sqlClient();
    const cid=Number(body.customer_id);
    if (Number.isInteger(cid) && cid>0) {
      const rows=await sql`SELECT id,name,phone,notes,created_at FROM shared_customers WHERE id=${cid} LIMIT 1`;
      if(rows.length) return rows[0];
    }
    const qn=String(body.customer_name||'').trim();
    const qp=String(body.customer_phone||'').trim();
    if (!qn && !qp) return null;
    const all=await sql`SELECT id,name,phone,notes,created_at FROM shared_customers ORDER BY id ASC`;
    const nq=normalize(qn), np=normalize(qp);
    let found=all.find(c => normalize(c.name)===nq || (np && normalize(c.phone)===np));
    if(!found && nq) found=all.find(c => normalize(`${c.name}-${c.phone}`)===nq || normalize(c.name).includes(nq));
    if(found) return found;
    if(!qn) return null;
    const created=await sql`INSERT INTO shared_customers(name,phone,notes) VALUES(${qn?String(body.customer_name).trim():''},${qp},'') RETURNING id,name,phone,notes,created_at`;
    return created[0];
  }
  const newLabel=()=>`D-${Math.floor(100000+Math.random()*900000)}`;
  async function devices(search='') {
    const sql=sqlClient();
    const q=String(search||'').trim();
    if(!q) return sql`SELECT d.*,COALESCE(c.name,d.customer_name_snapshot,'-') AS customer_name,COALESCE(c.phone,d.customer_phone_snapshot,'-') AS customer_phone FROM shared_devices d LEFT JOIN shared_customers c ON c.id=d.customer_id ORDER BY d.id DESC`;
    const like='%'+q+'%';
    return sql`SELECT d.*,COALESCE(c.name,d.customer_name_snapshot,'-') AS customer_name,COALESCE(c.phone,d.customer_phone_snapshot,'-') AS customer_phone FROM shared_devices d LEFT JOIN shared_customers c ON c.id=d.customer_id WHERE c.name ILIKE ${like} OR c.phone ILIKE ${like} OR d.label_number ILIKE ${like} OR d.serial_number ILIKE ${like} OR d.model ILIKE ${like} OR d.device_type ILIKE ${like} ORDER BY d.id DESC`;
  }
  async function controllers() {
    const sql=sqlClient();
    return sql`SELECT c.*,COALESCE(u.name,c.customer_name_snapshot,'-') AS customer_name,COALESCE(u.phone,c.customer_phone_snapshot,'-') AS customer_phone FROM shared_controllers c LEFT JOIN shared_customers u ON u.id=c.customer_id ORDER BY c.id DESC`;
  }
  async function migrate(payload) {
    await ready();
    const sql=sqlClient();
    const incoming=payload||{};
    const cm=new Map();
    for(const c of (Array.isArray(incoming.customers)?incoming.customers:[])) {
      if(!c?.name) continue;
      const p=String(c.phone||'').trim();
      const existing=(await sql`SELECT id,name,phone,notes,created_at FROM shared_customers WHERE name=${String(c.name).trim()} AND phone=${p} LIMIT 1`)[0];
      let row=existing;
      if(!row) row=(await sql`INSERT INTO shared_customers(name,phone,notes) VALUES(${String(c.name).trim()},${p},${String(c.notes||'')}) RETURNING id,name,phone,notes,created_at`)[0];
      if(c.id!=null) cm.set(Number(c.id),Number(row.id));
    }
    for(const d of (Array.isArray(incoming.devices)?incoming.devices:[])) {
      const mapped=cm.get(Number(d.customer_id)); if(!mapped) continue;
      const exists=await sql`SELECT id FROM shared_devices WHERE label_number=${d.label_number||null} LIMIT 1`;
      if(exists.length) continue;
      await sql`INSERT INTO shared_devices(customer_id,device_type,model,serial_number,status,received_at,delivered_at,notes,label_number,customer_name_snapshot,customer_phone_snapshot) VALUES(${mapped},${String(d.device_type||'Other')},${String(d.model||'')},${String(d.serial_number||'')},${String(d.status||'داخل المحل')},COALESCE(${d.received_at||null},now()),${d.delivered_at||null},${String(d.notes||'')},${d.label_number||null},'', '')`;
    }
    return {ok:true};
  }
  return {url:getUrl,source:getSource,configured,ready,sql:sqlClient,customers,resolveCustomer,devices,controllers,migrate,newLabel};
})();

// Production safety: never pretend that /tmp SQLite is permanent on Vercel.
// Without a shared database URL, writes would disappear between invocations and
// different users could see different data. Fail clearly instead.
app.use((req, res, next) => {
  const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
  const sharedConfigured = sharedStore.configured();
  const dataPath = /^\/api\/(customers|devices|controllers)(\/|$)/.test(req.path)
    || /^\/api\/settings(\/|$)/.test(req.path)
    || req.path === '/api/auth/login'
    || req.path === '/api/shared-stats'
    || req.path === '/api/migrate-local';
  if (isVercel && dataPath && !sharedConfigured) {
    return res.status(503).json({
      message: 'قاعدة البيانات المشتركة غير مفعّلة. أضف DATABASE_URL في Vercel ثم اعمل Redeploy.'
    });
  }
  next();
});

// =====================================================================
// AUTHORITATIVE shared CRUD. This bypasses Vercel /tmp entirely whenever a
// database URL is configured, making the same records visible on every device.
// =====================================================================
app.use(async (req,res,next) => {
  if (!sharedStore.url()) return next();
  const path=req.path;
  try {
    await sharedStore.ready();

    if (req.method==='GET' && path==='/api/customers') return res.json(await sharedStore.customers());
    if (req.method==='GET' && path==='/api/devices') return res.json(await sharedStore.devices(req.query?.search||''));
    if (req.method==='GET' && path==='/api/controllers') return res.json(await sharedStore.controllers());

    if (path==='/api/customers' && req.method==='POST') {
      const b=req.body||{}; if(!String(b.name||'').trim() || !String(b.phone||'').trim()) return res.status(400).json({message:'اسم العميل ورقم الهاتف مطلوبان'});
      const sql=sharedStore.sql(); const row=(await sql`INSERT INTO shared_customers(name,phone,notes) VALUES(${String(b.name).trim()},${String(b.phone).trim()},${String(b.notes||'')}) RETURNING id,name,phone,notes,created_at`)[0];
      return res.status(201).json(row);
    }
    if (path.startsWith('/api/customers/') && req.method==='PUT') {
      const id=Number(path.split('/').pop()), b=req.body||{}; const sql=sharedStore.sql();
      const rows=await sql`UPDATE shared_customers SET name=${String(b.name||'').trim()},phone=${String(b.phone||'').trim()},notes=${String(b.notes||'')} WHERE id=${id} RETURNING id,name,phone,notes,created_at`;
      if(!rows.length) return res.status(404).json({message:'العميل غير موجود'});
      await sql`UPDATE shared_devices SET customer_name_snapshot=${rows[0].name},customer_phone_snapshot=${rows[0].phone} WHERE customer_id=${id}`;
      await sql`UPDATE shared_controllers SET customer_name_snapshot=${rows[0].name},customer_phone_snapshot=${rows[0].phone} WHERE customer_id=${id}`;
      return res.json(rows[0]);
    }
    if (path.startsWith('/api/customers/') && req.method==='DELETE') {
      const id=Number(path.split('/').pop()), sql=sharedStore.sql();
      const linked=await sql`SELECT EXISTS(SELECT 1 FROM shared_devices WHERE customer_id=${id}) AS d, EXISTS(SELECT 1 FROM shared_controllers WHERE customer_id=${id}) AS c`;
      if(linked[0]?.d || linked[0]?.c) return res.status(400).json({message:'لا يمكن حذف العميل لأنه مرتبط بأجهزة أو دراعات مسجلة.'});
      await sql`DELETE FROM shared_customers WHERE id=${id}`; return res.json({message:'تم حذف العميل بنجاح'});
    }

    if (path==='/api/devices' && req.method==='POST') {
      const b=req.body||{}; if(!b.device_type) return res.status(400).json({message:'نوع الجهاز مطلوب'});
      const customer=await sharedStore.resolveCustomer(b); if(!customer) return res.status(404).json({message:'العميل غير موجود. تأكد من بيانات العميل.'});
      const sql=sharedStore.sql(); let label=sharedStore.newLabel();
      for(let i=0;i<30;i++){const e=await sql`SELECT 1 FROM shared_devices WHERE label_number=${label}`; if(!e.length) break; label=sharedStore.newLabel();}
      const status=String(b.status||'داخل المحل');
      const row=(await sql`INSERT INTO shared_devices(customer_id,device_type,model,serial_number,status,notes,label_number,customer_name_snapshot,customer_phone_snapshot,delivered_at) VALUES(${customer.id},${String(b.device_type)},${String(b.model||'')},${String(b.serial_number||'')},${status},${String(b.notes||'')},${label},${customer.name},${customer.phone||''},CASE WHEN ${status}='تم التسليم' THEN now() ELSE NULL END) RETURNING id`)[0];
      const out=(await sql`SELECT d.*,COALESCE(c.name,d.customer_name_snapshot,'-') AS customer_name,COALESCE(c.phone,d.customer_phone_snapshot,'-') AS customer_phone FROM shared_devices d LEFT JOIN shared_customers c ON c.id=d.customer_id WHERE d.id=${row.id}`)[0];
      return res.status(201).json(out);
    }
    if (path.startsWith('/api/devices/') && req.method==='PUT') {
      const id=Number(path.split('/').pop()), b=req.body||{}, sql=sharedStore.sql();
      const exists=await sql`SELECT id FROM shared_devices WHERE id=${id}`; if(!exists.length) return res.status(404).json({message:'الجهاز غير موجود'});
      const customer=await sharedStore.resolveCustomer(b); if(!customer) return res.status(404).json({message:'العميل غير موجود. تأكد من بيانات العميل.'});
      const status=String(b.status||'داخل المحل');
      await sql`UPDATE shared_devices SET customer_id=${customer.id},device_type=${String(b.device_type||'Other')},model=${String(b.model||'')},serial_number=${String(b.serial_number||'')},status=${status},notes=${String(b.notes||'')},customer_name_snapshot=${customer.name},customer_phone_snapshot=${customer.phone||''},delivered_at=CASE WHEN ${status}='تم التسليم' THEN COALESCE(delivered_at,now()) ELSE NULL END WHERE id=${id}`;
      return res.json((await sql`SELECT d.*,COALESCE(c.name,d.customer_name_snapshot,'-') AS customer_name,COALESCE(c.phone,d.customer_phone_snapshot,'-') AS customer_phone FROM shared_devices d LEFT JOIN shared_customers c ON c.id=d.customer_id WHERE d.id=${id}`)[0]);
    }
    if (path.startsWith('/api/devices/') && req.method==='DELETE') {
      const id=Number(path.split('/').pop()); const label=String(req.query?.label_number||req.body?.label_number||'').trim(); const sql=sharedStore.sql();
      if(label) await sql`DELETE FROM shared_devices WHERE id=${id} OR label_number=${label}`; else await sql`DELETE FROM shared_devices WHERE id=${id}`;
      return res.json({message:'تم حذف الجهاز بنجاح'});
    }

    if (path==='/api/health' && req.method==='GET') {
      const sql=sharedStore.sql();
      const table=(await sql`
        SELECT to_regclass('public.shared_settings') AS shared_settings_table
      `)[0];
      const x=(await sql`
        SELECT username,shop_name,language,theme,credential_state,updated_at
        FROM shared_settings WHERE id=1
      `)[0] || null;
      res.setHeader('Cache-Control','no-store, max-age=0');
      return res.json({
        ok:true,
        databaseConfigured:true,
        databaseSource:sharedStore.source(),
        sharedSettingsTable:Boolean(table?.shared_settings_table),
        accountInitialized:Boolean(x),
        username:x?.username || null,
        theme:x?.theme || null,
        language:x?.language || null,
        credentialState:x?.credential_state || null,
        updatedAt:x?.updated_at || null
      });
    }

    if (path==='/api/settings' && req.method==='GET') {
      const sql=sharedStore.sql();
      const x=(await sql`SELECT username,shop_name,language,theme FROM shared_settings WHERE id=1`)[0];
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      return res.json({username:x.username,shopName:x.shop_name,language:x.language,theme:x.theme});
    }
    if (path==='/api/auth/login' && req.method==='POST') {
      const b=req.body||{}, sql=sharedStore.sql();
      const suppliedUsername=String(b.username||'').trim();
      const suppliedPassword=String(b.password||'');
      let x=(await sql`SELECT username,password,shop_name,language,theme,credential_state FROM shared_settings WHERE id=1`)[0];

      if (!x) {
        return res.status(503).json({message:'إعدادات تسجيل الدخول غير مهيأة في قاعدة البيانات المشتركة'});
      }

      // The starter account remains the authoritative account until the owner
      // explicitly changes it inside the Settings page. This repairs rows left
      // behind by earlier releases and makes a newly connected Neon branch
      // immediately usable with the published starter credentials.
      if (String(x.credential_state || 'bootstrap') === 'bootstrap') {
        await sql`
          UPDATE shared_settings
          SET username='admin',
              password='4321',
              credential_state='bootstrap',
              updated_at=now()
          WHERE id=1
        `;
        x=(await sql`SELECT username,password,shop_name,language,theme,credential_state FROM shared_settings WHERE id=1`)[0];
      }

      if (suppliedUsername !== String(x.username) || suppliedPassword !== String(x.password)) {
        return res.status(401).json({
          message:'اسم المستخدم أو كلمة المرور غير صحيحة',
          code:'INVALID_CREDENTIALS'
        });
      }

      res.setHeader('Cache-Control', 'no-store, max-age=0');
      return res.json({
        ok:true,
        username:x.username,
        shopName:x.shop_name,
        language:x.language,
        theme:x.theme
      });
    }

    if (path==='/api/settings/account' && req.method==='PUT') {
      const b=req.body||{}, sql=sharedStore.sql();
      const x=(await sql`SELECT username,password FROM shared_settings WHERE id=1`)[0];

      if (!x ||
          String(b.currentUsername||'').trim() !== String(x.username) ||
          String(b.currentPassword||'') !== String(x.password)) {
        return res.status(401).json({message:'اسم المستخدم أو كلمة السر الحالية غير صحيحة'});
      }

      const nextUsername=String(b.username||'').trim();
      const nextPassword=String(b.newPassword||'');

      if (!nextUsername) {
        return res.status(400).json({message:'اسم المستخدم الجديد مطلوب'});
      }
      if (nextPassword.length < 4) {
        return res.status(400).json({message:'كلمة السر الجديدة يجب أن تكون 4 أحرف أو أرقام على الأقل'});
      }

      await sql`
        UPDATE shared_settings
        SET username=${nextUsername},
            password=${nextPassword},
            credential_state='custom',
            updated_at=now()
        WHERE id=1
      `;

      const fresh=(await sql`SELECT username FROM shared_settings WHERE id=1`)[0];
      return res.json({ok:true,username:fresh.username});
    }
    if (path==='/api/settings/preferences' && req.method==='PUT') {
      const b=req.body||{},sql=sharedStore.sql(); await sql`UPDATE shared_settings SET language=COALESCE(${b.language||null},language),theme=COALESCE(${b.theme||null},theme),shop_name=COALESCE(${b.shopName||null},shop_name),updated_at=now() WHERE id=1`; const x=(await sql`SELECT username,shop_name,language,theme FROM shared_settings WHERE id=1`)[0]; return res.json({username:x.username,shopName:x.shop_name,language:x.language,theme:x.theme});
    }
    if (path==='/api/settings/reset' && req.method==='POST') {
      const sql=sharedStore.sql();
      const b=req.body||{};
      const x=(await sql`SELECT password FROM shared_settings WHERE id=1`)[0];

      if (!x || String(b.currentPassword||'') !== String(x.password)) {
        return res.status(401).json({message:'كلمة السر الحالية غير صحيحة'});
      }

      await sql`
        UPDATE shared_settings
        SET username='admin',
            password='4321',
            shop_name='ABU AL-KHAIR GAMING SHOP',
            language='ar',
            theme='dark',
            credential_state='bootstrap',
            updated_at=now()
        WHERE id=1
      `;
      return res.json({ok:true});
    }
    if (path==='/api/shared-stats' && req.method==='GET') { const sql=sharedStore.sql(); const x=(await sql`SELECT (SELECT COUNT(*) FROM shared_customers) customers,(SELECT COUNT(*) FROM shared_devices) devices,(SELECT COUNT(*) FROM shared_controllers) controllers,(SELECT COUNT(*) FROM shared_devices WHERE status IN ('داخل المحل','Inside Shop')) devices_inside`)[0]; return res.json(x); }
    if (path==='/api/migrate-local' && req.method==='POST') return res.json(await sharedStore.migrate(req.body||{}));
    return next();
  } catch(e) { console.error('Authoritative shared API error:',e); return res.status(500).json({message:'حدث خطأ في قاعدة البيانات المشتركة'}); }
});

/*
========================================
SHARED SETTINGS / AUTH
========================================
*/

function getAppSettings() {
  return db.prepare(`SELECT * FROM app_settings WHERE id = 1`).get() || {
    id: 1,
    username: "admin",
    password: "4321",
    shop_name: "ABU AL-KHAIR GAMING SHOP",
    language: "ar",
    theme: "dark",
  };
}

// Shared account bootstrap is intentionally performed AFTER remote hydration.
// This prevents a stale local /tmp database from overriding the Neon copy.

app.get("/api/settings", (req, res) => {
  try {
    const settings = getAppSettings();
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      username: settings.username,
      shopName: settings.shop_name,
      language: settings.language,
      theme: settings.theme,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "حدث خطأ أثناء تحميل الإعدادات" });
  }
});

app.post("/api/auth/login", (req, res) => {
  try {
    const { username = "", password = "" } = req.body || {};
    const cleanUsername = String(username).trim();

    const settings = getAppSettings();
    const ok = cleanUsername === settings.username && String(password) === String(settings.password);
    if (!ok) return res.status(401).json({ message: "اسم المستخدم أو كلمة المرور غير صحيحة" });

    res.json({
      ok: true,
      username: settings.username,
      shopName: settings.shop_name,
      language: settings.language,
      theme: settings.theme,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "تعذر تسجيل الدخول" });
  }
});

// One-time migration path for a password that was previously stored only
// in localStorage on the old desktop version. It NEVER overwrites a password
// that has already been changed centrally.
app.post("/api/settings/migrate-legacy", (req, res) => {
  // Kept only for compatibility with older clients. It can never overwrite
  // a shared password in this release.
  try {
    const settings = getAppSettings();
    return res.json({ migrated: false, username: settings.username });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "تعذر مزامنة بيانات الدخول القديمة" });
  }
});

app.put("/api/settings/account", (req, res) => {
  try {
    const {
      currentPassword,
      username,
      newPassword,
    } = req.body || {};

    const settings = getAppSettings();
    const validCurrentPassword =
      Boolean(currentPassword) &&
      String(currentPassword) === String(settings.password);
    if (!validCurrentPassword) {
      return res.status(401).json({ message: "كلمة السر الحالية غير صحيحة" });
    }
    if (!username || !String(username).trim()) {
      return res.status(400).json({ message: "اسم المستخدم مطلوب" });
    }
    if (!newPassword || String(newPassword).length < 4) {
      return res.status(400).json({ message: "كلمة السر الجديدة يجب أن تكون 4 أحرف أو أرقام على الأقل" });
    }

    db.prepare(`
      UPDATE app_settings
      SET username = ?, password = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `).run(String(username).trim(), String(newPassword));

    res.json({ ok: true, username: String(username).trim() });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "حدث خطأ أثناء حفظ بيانات الدخول" });
  }
});

app.put("/api/settings/preferences", (req, res) => {
  try {
    const { language, theme, shopName } = req.body || {};
    db.prepare(`
      UPDATE app_settings
      SET language = COALESCE(?, language),
          theme = COALESCE(?, theme),
          shop_name = COALESCE(?, shop_name),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `).run(
      language || null,
      theme || null,
      shopName || null
    );
    const settings = getAppSettings();
    res.json({
      username: settings.username,
      shopName: settings.shop_name,
      language: settings.language,
      theme: settings.theme,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "حدث خطأ أثناء حفظ الإعدادات" });
  }
});

app.post("/api/settings/reset", (req, res) => {
  try {
    const { currentPassword } = req.body || {};
    const settings = getAppSettings();
    if (!currentPassword || String(currentPassword) !== String(settings.password)) {
      return res.status(401).json({ message: "كلمة السر الحالية غير صحيحة" });
    }
    db.prepare(`
      UPDATE app_settings
      SET username='admin', password='4321', shop_name='ABU AL-KHAIR GAMING SHOP',
          language='ar', theme='dark', updated_at=CURRENT_TIMESTAMP
      WHERE id=1
    `).run();
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "تعذر إعادة الإعدادات" });
  }
});

/*
========================================
ONE-TIME OLD BROWSER DATA MIGRATION
========================================
*/

app.post("/api/migrate-local", (req, res) => {
  try {
    const incoming = req.body || {};
    const customerCount = db.prepare(`SELECT COUNT(*) AS count FROM customers`).get().count;
    const deviceCount = db.prepare(`SELECT COUNT(*) AS count FROM devices`).get().count;
    const controllerCount = db.prepare(`SELECT COUNT(*) AS count FROM controllers`).get().count;

    // Accept legacy customer data even when the shared database already has
    // some records. Merge by normalized name+phone instead of blocking the
    // migration; this prevents the "customer not found" problem after a
    // desktop-to-Vercel move.

    const insertCustomer = db.prepare(`INSERT INTO customers (id, name, phone, notes, created_at) VALUES (?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))`);
    const insertDevice = db.prepare(`INSERT INTO devices (id, customer_id, device_type, model, serial_number, status, received_at, delivered_at, notes, label_number) VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), ?, ?, ?)`);
    const insertController = db.prepare(`INSERT INTO controllers (id, customer_id, controller_type, model, serial_number, status, received_at, delivered_at, notes, label_number, quantity, condition, repair_cost) VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), ?, ?, ?, ?, ?, ?, ?)`);

    const tx = db.transaction(() => {
      const legacyCustomerMap = new Map();
      for (const c of Array.isArray(incoming.customers) ? incoming.customers : []) {
        const legacyId = Number(c.id);
        if (!Number.isInteger(legacyId) || legacyId <= 0 || !c.name || !c.phone) continue;
        const existing = resolveOrCreateCustomer({ name: String(c.name), phone: String(c.phone), notes: c.notes || "" });
        if (existing) legacyCustomerMap.set(legacyId, Number(existing.id));
      }

      for (const d of Array.isArray(incoming.devices) ? incoming.devices : []) {
        const id = Number(d.id);
        const legacyCustomerId = Number(d.customer_id);
        const customerId = legacyCustomerMap.get(legacyCustomerId) || legacyCustomerId;
        if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(customerId) || !d.device_type) continue;
        const existingDevice = db.prepare(`SELECT id FROM devices WHERE id = ?`).get(id);
        if (!existingDevice) {
          insertDevice.run(id, customerId, d.device_type, d.model || "", d.serial_number || "", d.status || "داخل المحل", d.received_at || null, d.delivered_at || null, d.notes || "", d.label_number || null);
        }
      }

      for (const c of Array.isArray(incoming.controllers) ? incoming.controllers : []) {
        const id = Number(c.id);
        const legacyCustomerId = Number(c.customer_id);
        const customerId = legacyCustomerMap.get(legacyCustomerId) || legacyCustomerId;
        if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(customerId) || !c.controller_type) continue;
        const existingController = db.prepare(`SELECT id FROM controllers WHERE id = ?`).get(id);
        if (!existingController) {
          insertController.run(id, customerId, c.controller_type, c.model || "", c.serial_number || "", c.status || "داخل المحل", c.received_at || null, c.delivered_at || null, c.notes || "", c.label_number || null, Number(c.quantity || 1), c.condition || "Original", Number(c.repair_cost || 0));
        }
      }
    });

    tx();
    // Persist immediately so the next request/invocation sees the migrated
    // customers before a device save is attempted.
    res.json({ migrated: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "تعذر نقل البيانات القديمة" });
  }
});

/*
========================================
HEALTH
========================================
*/

app.get("/api/health", (req, res) => {
  res.json({ ok: true, service: "abu-al-khair-api" });
});

/*
========================================
MAIN
========================================
*/

app.get("/", (req, res) => {
  res.json({
    message:
      "ABU AL-KHAIR GAMING SHOP API is running",
    database:
      dbPath,
  });
});

/*
========================================
CUSTOMERS
========================================
*/

app.get("/api/customers", (req, res) => {
  try {
    const customers = db
      .prepare(`
        SELECT *
        FROM customers
        ORDER BY id DESC
      `)
      .all();

    res.json(customers);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء تحميل العملاء",
    });
  }
});


/*
========================================
CUSTOMER LOOKUP
========================================
*/

function normalizeCustomerValue(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\s\-–—()_.+]/g, "");
}

function resolveOrCreateCustomer({ customerId, name, phone, notes = "" } = {}) {
  let customer = null;
  const numericId = Number(customerId);
  if (Number.isInteger(numericId) && numericId > 0) {
    customer = db.prepare(`SELECT * FROM customers WHERE id = ?`).get(numericId) || null;
  }

  // The devices form often sends the visible value "Name - Phone" when the
  // user typed it but did not click the dropdown item. Parse that value here
  // so saving a device never depends on a prior browser selection.
  let rawName = String(name || "").trim();
  let rawPhone = String(phone || "").trim();
  if ((!rawPhone || !rawName) && rawName.includes("-")) {
    const parts = rawName.split(/\s*[-–—]\s*/);
    if (parts.length >= 2 && parts[0].trim() && parts.slice(1).join("-").trim()) {
      rawName = parts[0].trim();
      if (!rawPhone) rawPhone = parts.slice(1).join("-").trim();
    }
  }

  const submittedName = normalizeCustomerValue(rawName);
  const submittedPhone = normalizeCustomerValue(rawPhone);

  if (!customer && (submittedName || submittedPhone)) {
    const candidates = db.prepare(`SELECT * FROM customers ORDER BY id DESC`).all();
    customer = candidates.find((item) => {
      const n = normalizeCustomerValue(item.name);
      const ph = normalizeCustomerValue(item.phone);
      const combined = normalizeCustomerValue(`${item.name}-${item.phone}`);
      return (submittedName && (n === submittedName || combined === submittedName)) ||
             (submittedPhone && ph === submittedPhone);
    }) || null;
  }

  // If the customer does not exist on the server yet, create it from the
  // submitted values. A phone number is helpful but is NOT required; the
  // customer name is enough to link a newly registered device.
  if (!customer && submittedName) {
    const existingByName = db.prepare(`
      SELECT * FROM customers
      WHERE lower(trim(name)) = lower(trim(?))
      LIMIT 1
    `).get(rawName);
    if (existingByName) {
      customer = existingByName;
    } else {
      const result = db.prepare(`
        INSERT INTO customers (name, phone, notes) VALUES (?, ?, ?)
      `).run(rawName, rawPhone, String(notes || ""));
      customer = db.prepare(`SELECT * FROM customers WHERE id = ?`).get(result.lastInsertRowid);
    }
  }

  return customer;
}

app.get("/api/customers/lookup", (req, res) => {
  try {
    const query = normalizeCustomerValue(req.query.q);
    if (!query) return res.json({ customer: null, matches: [] });

    const customers = db.prepare(`
      SELECT * FROM customers ORDER BY id DESC
    `).all();

    const matches = customers.filter((customer) => {
      const name = normalizeCustomerValue(customer.name);
      const phone = normalizeCustomerValue(customer.phone);
      const combined = normalizeCustomerValue(`${customer.name}-${customer.phone}`);
      return (
        name === query ||
        phone === query ||
        combined === query ||
        name.includes(query) ||
        phone.includes(query) ||
        combined.includes(query)
      );
    });

    const exact = matches.filter((customer) => {
      const name = normalizeCustomerValue(customer.name);
      const phone = normalizeCustomerValue(customer.phone);
      const combined = normalizeCustomerValue(`${customer.name}-${customer.phone}`);
      return name === query || phone === query || combined === query;
    });

    res.json({
      customer: exact.length === 1 ? exact[0] : (matches.length === 1 ? matches[0] : null),
      matches,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "حدث خطأ أثناء البحث عن العميل" });
  }
});

app.post("/api/customers", (req, res) => {
  try {
    const {
      name,
      phone,
      notes,
    } = req.body;

    if (!name || !phone) {
      return res.status(400).json({
        message:
          "اسم العميل ورقم الهاتف مطلوبان",
      });
    }

    const result = db
      .prepare(`
        INSERT INTO customers
        (name, phone, notes)
        VALUES (?, ?, ?)
      `)
      .run(
        name.trim(),
        phone.trim(),
        notes || ""
      );

    const customer = db
      .prepare(`
        SELECT *
        FROM customers
        WHERE id = ?
      `)
      .get(result.lastInsertRowid);

    res.status(201).json(customer);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء إضافة العميل",
    });
  }
});

app.put("/api/customers/:id", (req, res) => {
  try {
    const id = Number(req.params.id);

    const {
      name,
      phone,
      notes,
    } = req.body;

    if (!name || !phone) {
      return res.status(400).json({
        message:
          "اسم العميل ورقم الهاتف مطلوبان",
      });
    }

    const existing = db
      .prepare(`
        SELECT *
        FROM customers
        WHERE id = ?
      `)
      .get(id);

    if (!existing) {
      return res.status(404).json({
        message:
          "العميل غير موجود",
      });
    }

    db.prepare(`
      UPDATE customers
      SET
        name = ?,
        phone = ?,
        notes = ?
      WHERE id = ?
    `).run(
      name.trim(),
      phone.trim(),
      notes || "",
      id
    );

    const customer = db
      .prepare(`
        SELECT *
        FROM customers
        WHERE id = ?
      `)
      .get(id);

    res.json(customer);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء تعديل العميل",
    });
  }
});

app.delete("/api/customers/:id", (req, res) => {
  try {
    const id = Number(req.params.id);

    const customer = db
      .prepare(`
        SELECT *
        FROM customers
        WHERE id = ?
      `)
      .get(id);

    if (!customer) {
      return res.status(404).json({
        message:
          "العميل غير موجود",
      });
    }

    const devicesCount =
      db
        .prepare(`
          SELECT COUNT(*) AS count
          FROM devices
          WHERE customer_id = ?
        `)
        .get(id).count;

    const controllersCount =
      db
        .prepare(`
          SELECT COUNT(*) AS count
          FROM controllers
          WHERE customer_id = ?
        `)
        .get(id).count;

    if (
      devicesCount > 0 ||
      controllersCount > 0
    ) {
      return res.status(400).json({
        message:
          "لا يمكن حذف العميل لأنه مرتبط بأجهزة أو دراعات مسجلة. احذف السجلات المرتبطة أولاً.",
      });
    }

    db.prepare(`
      DELETE FROM customers
      WHERE id = ?
    `).run(id);

    res.json({
      message:
        "تم حذف العميل بنجاح",
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء حذف العميل",
    });
  }
});

/*
========================================
DEVICES
========================================
*/

app.get("/api/devices", async (req, res) => {
  try {
    const search =
      req.query.search
        ? req.query.search.trim()
        : "";

    let devices;

    if (search) {
      devices = db
        .prepare(`
          SELECT
            devices.*,
            COALESCE(customers.name, devices.customer_name_snapshot, '-') AS customer_name,
            COALESCE(customers.phone, devices.customer_phone_snapshot, '-') AS customer_phone
          FROM devices
          LEFT JOIN customers
            ON devices.customer_id = customers.id
          WHERE
            customers.name LIKE ?
            OR customers.phone LIKE ?
            OR devices.label_number LIKE ?
            OR devices.serial_number LIKE ?
            OR devices.model LIKE ?
          ORDER BY devices.id DESC
        `)
        .all(
          `%${search}%`,
          `%${search}%`,
          `%${search}%`,
          `%${search}%`,
          `%${search}%`
        );
    } else {
      devices = db
        .prepare(`
          SELECT
            devices.*,
            COALESCE(customers.name, devices.customer_name_snapshot, '-') AS customer_name,
            COALESCE(customers.phone, devices.customer_phone_snapshot, '-') AS customer_phone
          FROM devices
          LEFT JOIN customers
            ON devices.customer_id = customers.id
          ORDER BY devices.id DESC
        `)
        .all();
    }

    if (blobUrl() && Array.isArray(devices) && devices.length) {
      const tombstones = await getDeletedDeviceTombstones();
      const deletedIds = new Set(tombstones.map((row) => Number(row.device_id)));
      const deletedLabels = new Set(tombstones.map((row) => String(row.label_number || "").trim()).filter(Boolean));
      devices = devices.filter((device) =>
        !deletedIds.has(Number(device.id)) &&
        !deletedLabels.has(String(device.label_number || "").trim())
      );
    }

    res.json(devices);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء تحميل الأجهزة",
    });
  }
});

app.post("/api/devices", (req, res) => {
  try {
    let {
      customer_id,
      customer_name,
      customer_phone,
      device_type,
      model,
      serial_number,
      status,
      notes,
    } = req.body;

    if (!device_type || (!customer_id && !customer_name && !customer_phone)) {
      return res.status(400).json({
        message:
          "العميل ونوع الجهاز مطلوبان",
      });
    }

    let customer = resolveOrCreateCustomer({
      customerId: customer_id,
      name: customer_name,
      phone: customer_phone,
    });

    if (!customer) {
      return res.status(404).json({
        message:
          "العميل غير موجود. تأكد من بيانات العميل.",
      });
    }

    // Always use the resolved server-side id.
    customer_id = customer.id;

    const finalStatus =
      status || "داخل المحل";

    const labelNumber =
      createLabelNumber("device");

    const result = db
      .prepare(`
        INSERT INTO devices
        (
          customer_id,
          device_type,
          model,
          serial_number,
          status,
          notes,
          label_number,
          customer_name_snapshot,
          customer_phone_snapshot
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        customer_id,
        device_type,
        model || "",
        serial_number || "",
        finalStatus,
        notes || "",
        labelNumber,
        customer.name,
        customer.phone || ""
      );

    const deviceId =
      result.lastInsertRowid;

    recordMovement({
      record_type: "device",
      record_id: deviceId,
      customer_id,
      action: "استلام",
      status: finalStatus,
      notes:
        notes ||
        "تم تسجيل الجهاز واستلامه",
    });

    if (finalStatus === "تم التسليم") {
      db.prepare(`
        UPDATE devices
        SET delivered_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(deviceId);
    }

    const device = db
      .prepare(`
        SELECT
          devices.*,
          COALESCE(customers.name, devices.customer_name_snapshot, '-') AS customer_name,
          COALESCE(customers.phone, devices.customer_phone_snapshot, '-') AS customer_phone
        FROM devices
        LEFT JOIN customers
          ON devices.customer_id = customers.id
        WHERE devices.id = ?
      `)
      .get(deviceId);

    res.status(201).json(device);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء إضافة الجهاز",
    });
  }
});

app.put("/api/devices/:id", (req, res) => {
  try {
    const id = Number(req.params.id);

    let {
      customer_id,
      customer_name,
      customer_phone,
      device_type,
      model,
      serial_number,
      status,
      notes,
    } = req.body;

    if (!device_type || (!customer_id && !customer_name && !customer_phone)) {
      return res.status(400).json({
        message:
          "العميل ونوع الجهاز مطلوبان",
      });
    }

    const device = db
      .prepare(`
        SELECT *
        FROM devices
        WHERE id = ?
      `)
      .get(id);

    if (!device) {
      return res.status(404).json({
        message:
          "الجهاز غير موجود",
      });
    }

    let customer = resolveOrCreateCustomer({
      customerId: customer_id,
      name: customer_name,
      phone: customer_phone,
    });

    if (!customer) {
      return res.status(404).json({
        message:
          "العميل غير موجود. تأكد من بيانات العميل.",
      });
    }

    // Always use the resolved server-side id.
    customer_id = customer.id;

    const finalStatus =
      status || "داخل المحل";

    db.prepare(`
      UPDATE devices
      SET
        customer_id = ?,
        device_type = ?,
        model = ?,
        serial_number = ?,
        status = ?,
        notes = ?,
        delivered_at = CASE
          WHEN ? = 'تم التسليم'
            THEN COALESCE(
              delivered_at,
              CURRENT_TIMESTAMP
            )
          ELSE NULL
        END
      WHERE id = ?
    `).run(
      customer_id,
      device_type,
      model || "",
      serial_number || "",
      finalStatus,
      notes || "",
      finalStatus,
      id
    );

    db.prepare(`
      UPDATE devices
      SET customer_name_snapshot = ?, customer_phone_snapshot = ?
      WHERE id = ?
    `).run(customer.name, customer.phone, id);

    const action =
      getMovementAction(
        device.status,
        finalStatus
      );

    recordMovement({
      record_type: "device",
      record_id: id,
      customer_id,
      action,
      status: finalStatus,
      notes: notes || "",
    });

    const updated = db
      .prepare(`
        SELECT
          devices.*,
          COALESCE(customers.name, devices.customer_name_snapshot, '-') AS customer_name,
          COALESCE(customers.phone, devices.customer_phone_snapshot, '-') AS customer_phone
        FROM devices
        LEFT JOIN customers
          ON devices.customer_id = customers.id
        WHERE devices.id = ?
      `)
      .get(id);

    res.json(updated);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء تعديل الجهاز",
    });
  }
});

function deleteFromDeviceDb(targetDb, id, labelNumber = "") {
  const byId = targetDb.prepare(`SELECT id FROM devices WHERE id = ?`).get(id);
  if (byId) {
    targetDb.prepare(`DELETE FROM devices WHERE id = ?`).run(id);
    return true;
  }
  if (labelNumber) {
    const byLabel = targetDb.prepare(`SELECT id FROM devices WHERE label_number = ?`).get(labelNumber);
    if (byLabel) {
      targetDb.prepare(`DELETE FROM devices WHERE id = ?`).run(byLabel.id);
      return true;
    }
  }
  return false;
}

async function recordDeviceDeleteTombstone({ id, labelNumber = "" }) {
  if (!blobUrl()) return;
  const sql = neon(blobUrl());
  await sql`CREATE TABLE IF NOT EXISTS deleted_devices (
    device_id integer,
    label_number text,
    deleted_at timestamptz NOT NULL DEFAULT NOW()
  )`;
  await sql`
    INSERT INTO deleted_devices (device_id, label_number)
    VALUES (${id}, ${labelNumber || null})
  `;
}

async function getDeletedDeviceTombstones() {
  if (!blobUrl()) return [];
  const sql = neon(blobUrl());
  try {
    await sql`CREATE TABLE IF NOT EXISTS deleted_devices (
      device_id integer,
      label_number text,
      deleted_at timestamptz NOT NULL DEFAULT NOW()
    )`;
    return await sql`SELECT device_id, label_number FROM deleted_devices`;
  } catch (error) {
    console.warn("Deleted-device tombstones unavailable:", error);
    return [];
  }
}

app.delete("/api/devices/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const labelNumber = String(req.query?.label_number || req.body?.label_number || "").trim();
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "رقم الجهاز غير صالح" });
    }

    // Record the delete intent in a tiny shared Neon table first. This is the
    // durable cross-instance source of truth for deletions; the SQLite snapshot
    // is then updated best-effort. Even if another Vercel instance holds an
    // older snapshot, future GETs hide the tombstoned row immediately.
    if (blobUrl()) {
      await recordDeviceDeleteTombstone({ id, labelNumber });

      const remoteResult = await mutateLatestSharedSqlite((sharedDb) => ({
        changed: deleteFromDeviceDb(sharedDb, id, labelNumber),
      }));

      if (!remoteResult.changed) {
        // The row may exist only in this warm function. Delete locally and
        // persist the resulting snapshot; the tombstone guarantees the delete
        // remains effective if a stale snapshot is served later.
        const localChanged = deleteFromDeviceDb(db, id, labelNumber);
        if (localChanged) await persistDatabase();
      }

      return res.json({ message: "تم حذف الجهاز بنجاح" });
    }

    deleteFromDeviceDb(db, id, labelNumber);
    return res.json({ message: "تم حذف الجهاز بنجاح" });
  } catch (error) {
    console.error("Delete device error:", error);
    return res.status(500).json({ message: "حدث خطأ أثناء حذف الجهاز" });
  }
});

/*
========================================
LABEL SEARCH
========================================
*/

app.get(
  "/api/labels/:labelNumber",
  (req, res) => {
    try {
      const labelNumber =
        req.params.labelNumber.trim();

      const device = db
        .prepare(`
          SELECT
            devices.*,
            customers.name AS customer_name,
            customers.phone AS customer_phone,
            'Device' AS record_type
          FROM devices
          LEFT JOIN customers
            ON devices.customer_id = customers.id
          WHERE devices.label_number = ?
        `)
        .get(labelNumber);

      if (device) {
        return res.json(device);
      }

      const controller = db
        .prepare(`
          SELECT
            controllers.*,
            customers.name AS customer_name,
            customers.phone AS customer_phone,
            'Controller' AS record_type
          FROM controllers
          LEFT JOIN customers
            ON controllers.customer_id = customers.id
          WHERE controllers.label_number = ?
        `)
        .get(labelNumber);

      if (controller) {
        return res.json(controller);
      }

      res.status(404).json({
        message:
          "رقم الليبل غير موجود",
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message:
          "حدث خطأ أثناء البحث بالليبل",
      });
    }
  }
);

/*
========================================
CONTROLLERS
========================================
*/

app.get("/api/controllers", (req, res) => {
  try {
    const controllers = db
      .prepare(`
        SELECT
          controllers.*,
          COALESCE(customers.name, controllers.customer_name_snapshot, '-') AS customer_name,
          COALESCE(customers.phone, controllers.customer_phone_snapshot, '-') AS customer_phone
        FROM controllers
        LEFT JOIN customers
          ON controllers.customer_id = customers.id
        ORDER BY controllers.id DESC
      `)
      .all();

    res.json(controllers);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء تحميل الدراعات",
    });
  }
});

app.post("/api/controllers", (req, res) => {
  try {
    const {
      customer_id,
      controller_type,
      quantity,
      condition,
      repair_cost,
      status,
      notes,
    } = req.body;

    if (
      !customer_id ||
      !controller_type
    ) {
      return res.status(400).json({
        message:
          "العميل ونوع الدراع مطلوبان",
      });
    }

    const customer = db
      .prepare(`
        SELECT *
        FROM customers
        WHERE id = ?
      `)
      .get(customer_id);

    if (!customer) {
      return res.status(404).json({
        message:
          "العميل غير موجود",
      });
    }

    const controllerQuantity =
      Number(quantity) > 0
        ? Number(quantity)
        : 1;

    const controllerCondition =
      condition === "Copy"
        ? "Copy"
        : "Original";

    const controllerRepairCost =
      Number(repair_cost) >= 0
        ? Number(repair_cost)
        : 0;

    const finalStatus =
      status || "داخل المحل";

    const labelNumber =
      createLabelNumber("controller");

    const result = db
      .prepare(`
        INSERT INTO controllers
        (
          customer_id,
          controller_type,
          model,
          quantity,
          condition,
          repair_cost,
          status,
          notes,
          label_number,
          customer_name_snapshot,
          customer_phone_snapshot
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        customer_id,
        controller_type,
        "",
        controllerQuantity,
        controllerCondition,
        controllerRepairCost,
        finalStatus,
        notes || "",
        labelNumber,
        customer.name,
        customer.phone || ""
      );

    const controllerId =
      result.lastInsertRowid;

    recordMovement({
      record_type: "controller",
      record_id: controllerId,
      customer_id,
      action: "استلام",
      status: finalStatus,
      notes:
        notes ||
        "تم تسجيل الدراع واستلامه",
    });

    if (finalStatus === "تم التسليم") {
      db.prepare(`
        UPDATE controllers
        SET delivered_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(controllerId);
    }

    const controller = db
      .prepare(`
        SELECT
          controllers.*,
          customers.name AS customer_name,
          customers.phone AS customer_phone
        FROM controllers
        LEFT JOIN customers
          ON controllers.customer_id = customers.id
        WHERE controllers.id = ?
      `)
      .get(controllerId);

    res.status(201).json(controller);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء إضافة الدراع",
    });
  }
});

app.put(
  "/api/controllers/:id",
  (req, res) => {
    try {
      const id = Number(req.params.id);

      const {
        customer_id,
        controller_type,
        quantity,
        condition,
        repair_cost,
        status,
        notes,
      } = req.body;

      if (
        !customer_id ||
        !controller_type
      ) {
        return res.status(400).json({
          message:
            "العميل ونوع الدراع مطلوبان",
        });
      }

      const controller = db
        .prepare(`
          SELECT *
          FROM controllers
          WHERE id = ?
        `)
        .get(id);

      if (!controller) {
        return res.status(404).json({
          message:
            "الدراع غير موجود",
        });
      }

      const customer = db
        .prepare(`
          SELECT *
          FROM customers
          WHERE id = ?
        `)
        .get(customer_id);

      if (!customer) {
        return res.status(404).json({
          message:
            "العميل غير موجود",
        });
      }

      const controllerQuantity =
        Number(quantity) > 0
          ? Number(quantity)
          : 1;

      const controllerCondition =
        condition === "Copy"
          ? "Copy"
          : "Original";

      const controllerRepairCost =
        Number(repair_cost) >= 0
          ? Number(repair_cost)
          : 0;

      const finalStatus =
        status || "داخل المحل";

      db.prepare(`
        UPDATE controllers
        SET
          customer_id = ?,
          controller_type = ?,
          model = '',
          quantity = ?,
          condition = ?,
          repair_cost = ?,
          status = ?,
          notes = ?,
          delivered_at = CASE
            WHEN ? = 'تم التسليم'
              THEN COALESCE(
                delivered_at,
                CURRENT_TIMESTAMP
              )
            ELSE NULL
          END
        WHERE id = ?
      `).run(
        customer_id,
        controller_type,
        controllerQuantity,
        controllerCondition,
        controllerRepairCost,
        finalStatus,
        notes || "",
        finalStatus,
        id
      );

      const action =
        getMovementAction(
          controller.status,
          finalStatus
        );

      recordMovement({
        record_type: "controller",
        record_id: id,
        customer_id,
        action,
        status: finalStatus,
        notes: notes || "",
      });

      const updated = db
        .prepare(`
          SELECT
            controllers.*,
            customers.name AS customer_name,
            customers.phone AS customer_phone
          FROM controllers
          LEFT JOIN customers
            ON controllers.customer_id = customers.id
          WHERE controllers.id = ?
        `)
        .get(id);

      res.json(updated);
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message:
          "حدث خطأ أثناء تعديل الدراع",
      });
    }
  }
);

app.delete(
  "/api/controllers/:id",
  (req, res) => {
    try {
      const id = Number(req.params.id);

      const controller = db
        .prepare(`
          SELECT *
          FROM controllers
          WHERE id = ?
        `)
        .get(id);

      if (!controller) {
        return res.status(404).json({
          message:
            "الدراع غير موجود",
        });
      }

      db.prepare(`
        DELETE FROM controllers
        WHERE id = ?
      `).run(id);

      res.json({
        message:
          "تم حذف الدراع بنجاح",
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message:
          "حدث خطأ أثناء حذف الدراع",
      });
    }
  }
);

/*
========================================
MOVEMENT HISTORY
========================================
*/

app.get("/api/movements", (req, res) => {
  try {
    const {
      record_type,
      record_id,
    } = req.query;

    let movements;

    if (
      record_type &&
      record_id
    ) {
      movements = db
        .prepare(`
          SELECT
            movements.*,
            customers.name AS customer_name,
            customers.phone AS customer_phone
          FROM movements
          LEFT JOIN customers
            ON movements.customer_id = customers.id
          WHERE movements.record_type = ?
            AND movements.record_id = ?
          ORDER BY movements.id DESC
        `)
        .all(
          record_type,
          Number(record_id)
        );
    } else {
      movements = db
        .prepare(`
          SELECT
            movements.*,
            customers.name AS customer_name,
            customers.phone AS customer_phone
          FROM movements
          LEFT JOIN customers
            ON movements.customer_id = customers.id
          ORDER BY movements.id DESC
        `)
        .all();
    }

    res.json(movements);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء تحميل سجل الحركات",
    });
  }
});

app.post("/api/movements", (req, res) => {
  try {
    const {
      record_type,
      record_id,
      customer_id,
      action,
      status,
      notes,
    } = req.body;

    if (
      !record_type ||
      !record_id ||
      !action
    ) {
      return res.status(400).json({
        message:
          "نوع السجل ورقم السجل ونوع الحركة مطلوبين",
      });
    }

    if (
      record_type !== "device" &&
      record_type !== "controller"
    ) {
      return res.status(400).json({
        message:
          "نوع السجل غير صحيح",
      });
    }

    recordMovement({
      record_type,
      record_id: Number(record_id),
      customer_id: customer_id || null,
      action,
      status: status || "",
      notes: notes || "",
    });

    const movement = db
      .prepare(`
        SELECT
          movements.*,
          customers.name AS customer_name,
          customers.phone AS customer_phone
        FROM movements
        LEFT JOIN customers
          ON movements.customer_id = customers.id
        WHERE movements.id =
          last_insert_rowid()
      `)
      .get();

    res.status(201).json(movement);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء تسجيل الحركة",
    });
  }
});

/*
========================================
PRODUCTS
========================================
*/

app.get("/api/products", (req, res) => {
  try {
    const products = db
      .prepare(`
        SELECT *
        FROM products
        ORDER BY id DESC
      `)
      .all();

    res.json(products);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء تحميل المنتجات",
    });
  }
});

app.post("/api/products", (req, res) => {
  try {
    const {
      name,
      category,
      serial_number,
      purchase_price,
      sale_price,
      warranty_months,
    } = req.body;

    if (!name || !category) {
      return res.status(400).json({
        message:
          "اسم المنتج والقسم مطلوبان",
      });
    }

    const result = db
      .prepare(`
        INSERT INTO products
        (
          name,
          category,
          serial_number,
          purchase_price,
          sale_price,
          warranty_months
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(
        name.trim(),
        category.trim(),
        serial_number || "",
        Number(purchase_price) || 0,
        Number(sale_price) || 0,
        Number(warranty_months) || 0
      );

    const product = db
      .prepare(`
        SELECT *
        FROM products
        WHERE id = ?
      `)
      .get(result.lastInsertRowid);

    res.status(201).json(product);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message:
        "حدث خطأ أثناء إضافة المنتج",
    });
  }
});

/*
========================================
INVOICES
========================================
*/

app.get("/api/invoices", (req, res) => {
  try {
    const invoices = db
      .prepare(`
        SELECT
          sales.id,
          sales.invoice_number AS invoiceNumber,
          customers.name AS customerName,
          customers.phone AS customerPhone,
          sale_items.product_name AS deviceName,
          sale_items.serial_number AS serialNumber,
          sale_items.quantity AS quantity,
          sale_items.price AS price,
          sales.total AS total,
          sale_items.warranty_months AS warrantyMonths,
          sale_items.warranty_end AS warrantyEnd,
          DATE(sales.sale_date) AS purchaseDate,
          sales.sale_date AS invoiceDate
        FROM sales
        LEFT JOIN customers
          ON sales.customer_id = customers.id
        LEFT JOIN sale_items
          ON sales.id = sale_items.sale_id
        ORDER BY sales.id DESC
      `)
      .all();

    res.json(invoices);
  } catch (error) {
    console.error(
      "Get invoices error:",
      error
    );

    res.status(500).json({
      message:
        "حدث خطأ أثناء تحميل الفواتير",
    });
  }
});

/*
========================================
ADD INVOICE
========================================
*/

app.post("/api/invoices", (req, res) => {
  try {
    const {
      customerName,
      customerPhone,
      deviceName,
      serialNumber,
      price,
      purchaseDate,
      warrantyMonths,
      warrantyEnd,
    } = req.body;

    if (
      !customerName ||
      !customerPhone ||
      !deviceName ||
      !serialNumber ||
      price === undefined ||
      price === null ||
      price === ""
    ) {
      return res.status(400).json({
        message:
          "من فضلك أكمل بيانات الفاتورة",
      });
    }

    const transaction =
      db.transaction(() => {

        let customer = db
          .prepare(`
            SELECT *
            FROM customers
            WHERE phone = ?
            LIMIT 1
          `)
          .get(
            customerPhone.trim()
          );

        if (!customer) {
          const customerResult =
            db
              .prepare(`
                INSERT INTO customers
                (
                  name,
                  phone,
                  notes
                )
                VALUES (?, ?, ?)
              `)
              .run(
                customerName.trim(),
                customerPhone.trim(),
                "تم إنشاء العميل من فاتورة بيع"
              );

          customer = db
            .prepare(`
              SELECT *
              FROM customers
              WHERE id = ?
            `)
            .get(
              customerResult.lastInsertRowid
            );
        }

        const invoiceNumber =
          `INV-${Date.now()}`;

        const saleResult =
          db
            .prepare(`
              INSERT INTO sales
              (
                invoice_number,
                customer_id,
                total,
                payment_method,
                sale_date
              )
              VALUES (?, ?, ?, ?, ?)
            `)
            .run(
              invoiceNumber,
              customer.id,
              Number(price),
              "نقدي",
              purchaseDate
                ? `${purchaseDate}T00:00:00`
                : new Date().toISOString()
            );

        const saleId =
          saleResult.lastInsertRowid;

        db
          .prepare(`
            INSERT INTO sale_items
            (
              sale_id,
              product_id,
              product_name,
              serial_number,
              quantity,
              price,
              warranty_months,
              warranty_end
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .run(
            saleId,
            null,
            deviceName.trim(),
            serialNumber.trim(),
            1,
            Number(price),
            Number(warrantyMonths) || 0,
            warrantyEnd || null
          );

        return db
          .prepare(`
            SELECT
              sales.id,
              sales.invoice_number AS invoiceNumber,
              customers.name AS customerName,
              customers.phone AS customerPhone,
              sale_items.product_name AS deviceName,
              sale_items.serial_number AS serialNumber,
              sale_items.quantity AS quantity,
              sale_items.price AS price,
              sales.total AS total,
              sale_items.warranty_months AS warrantyMonths,
              sale_items.warranty_end AS warrantyEnd,
              DATE(sales.sale_date) AS purchaseDate,
              sales.sale_date AS invoiceDate
            FROM sales
            LEFT JOIN customers
              ON sales.customer_id = customers.id
            LEFT JOIN sale_items
              ON sales.id = sale_items.sale_id
            WHERE sales.id = ?
          `)
          .get(saleId);
      });

    const invoice =
      transaction();

    res.status(201).json(invoice);

  } catch (error) {
    console.error(
      "Save invoice error:",
      error
    );

    res.status(500).json({
      message:
        "حدث خطأ أثناء حفظ الفاتورة",
    });
  }
});

/*
========================================
SINGLE INVOICE
========================================
*/

app.get(
  "/api/invoices/:id",
  (req, res) => {
    try {
      const id =
        Number(req.params.id);

      const invoice =
        db
          .prepare(`
            SELECT
              sales.id,
              sales.invoice_number AS invoiceNumber,
              customers.name AS customerName,
              customers.phone AS customerPhone,
              sale_items.product_name AS deviceName,
              sale_items.serial_number AS serialNumber,
              sale_items.quantity AS quantity,
              sale_items.price AS price,
              sales.total AS total,
              sale_items.warranty_months AS warrantyMonths,
              sale_items.warranty_end AS warrantyEnd,
              DATE(sales.sale_date) AS purchaseDate,
              sales.sale_date AS invoiceDate
            FROM sales
            LEFT JOIN customers
              ON sales.customer_id = customers.id
            LEFT JOIN sale_items
              ON sales.id = sale_items.sale_id
            WHERE sales.id = ?
          `)
          .get(id);

      if (!invoice) {
        return res.status(404).json({
          message:
            "الفاتورة غير موجودة",
        });
      }

      res.json(invoice);

    } catch (error) {
      console.error(error);

      res.status(500).json({
        message:
          "حدث خطأ أثناء تحميل الفاتورة",
      });
    }
  }
);

/*
========================================
DELETE INVOICE
========================================
*/

app.delete(
  "/api/invoices/:id",
  (req, res) => {
    try {
      const id =
        Number(req.params.id);

      const invoice =
        db
          .prepare(`
            SELECT *
            FROM sales
            WHERE id = ?
          `)
          .get(id);

      if (!invoice) {
        return res.status(404).json({
          message:
            "الفاتورة غير موجودة",
        });
      }

      const transaction =
        db.transaction(() => {

          db.prepare(`
            DELETE FROM sale_items
            WHERE sale_id = ?
          `).run(id);

          db.prepare(`
            DELETE FROM sales
            WHERE id = ?
          `).run(id);
        });

      transaction();

      res.json({
        message:
          "تم حذف الفاتورة بنجاح",
      });

    } catch (error) {
      console.error(error);

      res.status(500).json({
        message:
          "حدث خطأ أثناء حذف الفاتورة",
      });
    }
  }
);

/*
========================================
WARRANTY SEARCH
========================================
*/

app.get(
  "/api/warranty/:serialNumber",
  (req, res) => {
    try {
      const serialNumber =
        req.params.serialNumber.trim();

      const warranty =
        db
          .prepare(`
            SELECT
              sales.id,
              sales.invoice_number AS invoiceNumber,
              customers.name AS customerName,
              customers.phone AS customerPhone,
              sale_items.product_name AS deviceName,
              sale_items.serial_number AS serialNumber,
              sale_items.price AS price,
              DATE(sales.sale_date) AS purchaseDate,
              sale_items.warranty_months AS warrantyMonths,
              sale_items.warranty_end AS warrantyEnd
            FROM sale_items
            INNER JOIN sales
              ON sale_items.sale_id = sales.id
            LEFT JOIN customers
              ON sales.customer_id = customers.id
            WHERE sale_items.serial_number = ?
            ORDER BY sales.id DESC
            LIMIT 1
          `)
          .get(serialNumber);

      if (!warranty) {
        return res.status(404).json({
          message:
            "لا يوجد جهاز بهذا السيريال",
        });
      }

      const today =
        new Date();

      today.setHours(
        0,
        0,
        0,
        0
      );

      const end =
        warranty.warrantyEnd
          ? new Date(
              warranty.warrantyEnd
            )
          : null;

      let warrantyStatus =
        "غير محدد";

      let daysLeft = null;

      if (end) {
        end.setHours(
          0,
          0,
          0,
          0
        );

        if (end < today) {
          warrantyStatus =
            "الضمان منتهي";

          daysLeft = 0;

        } else {

          const difference =
            end.getTime() -
            today.getTime();

          daysLeft =
            Math.ceil(
              difference /
              (1000 * 60 * 60 * 24)
            );

          if (daysLeft <= 30) {
            warrantyStatus =
              `ينتهي خلال ${daysLeft} يوم`;
          } else {
            warrantyStatus =
              "الضمان ساري";
          }
        }
      }

      res.json({
        ...warranty,
        warrantyStatus,
        daysLeft,
      });

    } catch (error) {
      console.error(error);

      res.status(500).json({
        message:
          "حدث خطأ أثناء البحث عن الضمان",
      });
    }
  }
);

module.exports = app;