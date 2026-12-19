const { neon } = require('@neondatabase/serverless');

function firstEnv(...names) {
  for (const name of names) { const value = String(process.env[name] || '').trim(); if (value) return value; }
  return '';
}

function connectionCandidates() {
  const out = [];
  const add = (name, value) => { const v=String(value||'').trim(); if (v && !out.some(x=>x.value===v)) out.push({name,value:v}); };
  add('POSTGRES_URL', process.env.POSTGRES_URL);
  add('DATABASE_URL', process.env.DATABASE_URL);
  add('POSTGRES_PRISMA_URL', process.env.POSTGRES_PRISMA_URL);
  add('POSTGRES_URL_NON_POOLING', process.env.POSTGRES_URL_NON_POOLING);
  add('NEON_DATABASE_URL', process.env.NEON_DATABASE_URL);
  const host=firstEnv('PGHOST','POSTGRES_HOST'), user=firstEnv('PGUSER','POSTGRES_USER'), password=firstEnv('PGPASSWORD','POSTGRES_PASSWORD');
  const database=firstEnv('PGDATABASE','POSTGRES_DATABASE')||'neondb', port=firstEnv('PGPORT','POSTGRES_PORT')||'5432';
  if(host&&user&&password){ const hostWithPort=/:\d+$/.test(host)?host:`${host}:${port}`; add('POSTGRES_* / PG*',`postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${hostWithPort}/${encodeURIComponent(database)}?sslmode=require`); }
  return out;
}

let cached=null;
async function getSql(){
  const candidates=connectionCandidates();
  if(!candidates.length) throw new Error('Neon database is not configured.');
  if(cached && candidates.some(c=>c.value===cached.value)) return cached.sql;
  let lastError=null;
  for(const candidate of candidates){ try{ const sql=neon(candidate.value); await sql`SELECT 1 AS ok`; cached={sql,value:candidate.value,source:candidate.name}; return sql; } catch(e){ lastError=e; } }
  throw new Error(lastError?.message || 'Unable to connect to Neon.');
}

async function ensureSharedSettings(sql){
  await sql`CREATE TABLE IF NOT EXISTS shared_settings (id integer PRIMARY KEY, username text NOT NULL DEFAULT 'admin', password text NOT NULL DEFAULT '4321', shop_name text NOT NULL DEFAULT 'ABU AL-KHAIR GAMING SHOP', language text NOT NULL DEFAULT 'ar', theme text NOT NULL DEFAULT 'dark', credential_state text NOT NULL DEFAULT 'bootstrap', updated_at timestamptz NOT NULL DEFAULT now())`;
  await sql`ALTER TABLE shared_settings ADD COLUMN IF NOT EXISTS username text NOT NULL DEFAULT 'admin'`;
  await sql`ALTER TABLE shared_settings ADD COLUMN IF NOT EXISTS password text NOT NULL DEFAULT '4321'`;
  await sql`ALTER TABLE shared_settings ADD COLUMN IF NOT EXISTS shop_name text NOT NULL DEFAULT 'ABU AL-KHAIR GAMING SHOP'`;
  await sql`ALTER TABLE shared_settings ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'ar'`;
  await sql`ALTER TABLE shared_settings ADD COLUMN IF NOT EXISTS theme text NOT NULL DEFAULT 'dark'`;
  await sql`ALTER TABLE shared_settings ADD COLUMN IF NOT EXISTS credential_state text NOT NULL DEFAULT 'bootstrap'`;
  await sql`INSERT INTO shared_settings (id,username,password,credential_state) VALUES (1,'admin','4321','bootstrap') ON CONFLICT (id) DO NOTHING`;
}

async function getSettings(sql){ return (await sql`SELECT id,username,password,shop_name,language,theme,credential_state,updated_at FROM shared_settings WHERE id=1`)[0]||null; }
module.exports={connectionCandidates,getSql,ensureSharedSettings,getSettings};
