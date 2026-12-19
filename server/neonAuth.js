const { neon } = require('@neondatabase/serverless');

function env(name) {
  return String(process.env[name] || '').trim();
}

function candidates() {
  const out = [];
  const push = (source, value) => {
    const v = String(value || '').trim();
    if (v && !out.some((x) => x.value === v)) out.push({ source, value: v });
  };

  const host = env('PGHOST') || env('POSTGRES_HOST');
  const user = env('PGUSER') || env('POSTGRES_USER');
  const password = env('PGPASSWORD') || env('POSTGRES_PASSWORD');
  const database = env('PGDATABASE') || env('POSTGRES_DATABASE') || 'neondb';
  const port = env('PGPORT') || '5432';

  if (host && user && password) {
    const hostWithPort = /:\d+$/.test(host) ? host : `${host}:${port}`;
    push('POSTGRES_* / PG*', `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${hostWithPort}/${encodeURIComponent(database)}?sslmode=require`);
  }

  push('POSTGRES_URL', process.env.POSTGRES_URL);
  push('POSTGRES_URL_NON_POOLING', process.env.POSTGRES_URL_NON_POOLING);
  push('POSTGRES_PRISMA_URL', process.env.POSTGRES_PRISMA_URL);
  push('DATABASE_URL', process.env.DATABASE_URL);
  push('NEON_DATABASE_URL', process.env.NEON_DATABASE_URL);
  return out;
}

let cached;

async function getSql() {
  if (cached?.sql) return cached;
  let lastError = null;
  for (const candidate of candidates()) {
    try {
      const sql = neon(candidate.value);
      await sql`SELECT 1 AS ok`;
      cached = { sql, source: candidate.source };
      return cached;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(lastError?.message || 'No supported Postgres connection is configured');
}

async function ensureAuthTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS shared_settings (
      id integer PRIMARY KEY,
      username text NOT NULL DEFAULT 'admin',
      password text NOT NULL DEFAULT '4321',
      shop_name text NOT NULL DEFAULT 'ABU AL-KHAIR GAMING SHOP',
      language text NOT NULL DEFAULT 'ar',
      theme text NOT NULL DEFAULT 'dark',
      credential_state text NOT NULL DEFAULT 'bootstrap',
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  await sql`
    ALTER TABLE shared_settings
    ADD COLUMN IF NOT EXISTS credential_state text NOT NULL DEFAULT 'bootstrap'
  `;
  await sql`
    INSERT INTO shared_settings(id)
    VALUES (1)
    ON CONFLICT(id) DO NOTHING
  `;
  // Bootstrap credentials stay fixed until a successful account change inside
  // the Settings page marks the account as custom.
  await sql`
    UPDATE shared_settings
    SET username='admin', password='4321', credential_state='bootstrap', updated_at=now()
    WHERE id=1 AND COALESCE(credential_state,'bootstrap')='bootstrap'
  `;
}

async function getLoginState() {
  const db = await getSql();
  await ensureAuthTable(db.sql);
  const rows = await db.sql`
    SELECT username,password,shop_name,language,theme,credential_state
    FROM shared_settings WHERE id=1
  `;
  return { ...db, row: rows[0] || null };
}

module.exports = { candidates, getSql, ensureAuthTable, getLoginState };
