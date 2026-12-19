const app = require('../server/serverless.js');

function ensureApiPath(req, fallbackPath) {
  let pathname = req.url || fallbackPath || '/';
  if (pathname.startsWith('http://') || pathname.startsWith('https://')) {
    try { pathname = new URL(pathname).pathname; } catch {}
  }
  if (!pathname.startsWith('/api')) {
    pathname = `/api${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
  }
  req.url = pathname;
}

module.exports = function handler(req, res, fallbackPath) {
  ensureApiPath(req, fallbackPath);
  return app(req, res);
};
