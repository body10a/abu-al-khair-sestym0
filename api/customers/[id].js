const handler = require('../_vercel-handler');
module.exports = (req, res) => {
  const id = req.query?.id;
  const path = id !== undefined ? `/api/customers/${encodeURIComponent(id)}` : '/api/customers';
  return handler(req, res, path);
};
