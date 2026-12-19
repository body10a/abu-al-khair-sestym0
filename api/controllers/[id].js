const handler = require('../_vercel-handler');
module.exports = (req, res) => {
  const id = req.query?.id;
  const path = id !== undefined ? `/api/controllers/${encodeURIComponent(id)}` : '/api/controllers';
  return handler(req, res, path);
};
