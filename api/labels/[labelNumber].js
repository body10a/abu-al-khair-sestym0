const handler = require('../_vercel-handler');
module.exports = (req, res) => {
  const label = req.query?.labelNumber;
  const path = label !== undefined ? `/api/labels/${encodeURIComponent(label)}` : '/api/labels';
  return handler(req, res, path);
};
