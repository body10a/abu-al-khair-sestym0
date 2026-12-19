const { getLoginState } = require('../server/neonAuth');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Abu-Alkhair-Health', 'direct-neon');
  try {
    const { source, row } = await getLoginState();
    return res.status(200).json({
      ok: true,
      route: 'direct-neon',
      databaseConfigured: true,
      databaseSource: source,
      sharedSettingsTable: true,
      accountInitialized: Boolean(row),
      username: row?.username || null,
      theme: row?.theme || null,
      language: row?.language || null,
      credentialState: row?.credential_state || null,
      updatedAt: row?.updated_at || null,
    });
  } catch (error) {
    console.error('Direct Neon health error:', error);
    return res.status(503).json({ ok: false, route: 'direct-neon', databaseConfigured: false });
  }
};
