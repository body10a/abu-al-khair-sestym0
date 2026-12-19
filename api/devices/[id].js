const handler = require('../_vercel-handler');
module.exports = (req, res) => {
  const id = req.query?.id;
  const path = id !== undefined ? `/api/devices/${encodeURIComponent(id)}` : '/api/devices';
  return handler(req, res, path);
};
