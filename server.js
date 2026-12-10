const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

const HTTPS_PORT = 443;
const HTTP_PORT = 80;
const ADMIN_PASSWORD = 'admin337';
const DIR = __dirname;
const CERT_DIR = path.join(DIR, 'uniflora.work.gd');
const DATA_FILE = path.join(DIR, 'plants.json');
const PHOTOS_DIR = path.join(DIR, 'photos');
if (!fs.existsSync(PHOTOS_DIR)) {
  fs.mkdirSync(PHOTOS_DIR, { recursive: true });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req, cb) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => cb(body));
}

function isValidAdmin(req) {
  const provided = req.headers['x-admin-password'];
  return typeof provided === 'string' && provided === ADMIN_PASSWORD;
}

function handleRequest(req, res) {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/login' && req.method === 'POST') {
    readBody(req, body => {
      try {
        const { password } = JSON.parse(body || '{}');
        if (typeof password === 'string' && password === ADMIN_PASSWORD) {
          return sendJson(res, 200, { ok: true });
        }
        return sendJson(res, 401, { error: 'Wrong admin password' });
      } catch {
        return sendJson(res, 400, { error: 'Invalid request' });
      }
    });
    return;
  }

  if (urlPath === '/api/plants' && req.method === 'GET') {
    fs.readFile(DATA_FILE, 'utf8', (err, raw) => {
      if (err) return sendJson(res, 200, []);
      try {
        sendJson(res, 200, JSON.parse(raw));
      } catch {
        sendJson(res, 500, { error: 'Invalid plants.json' });
      }
    });
    return;
  }

  if (urlPath === '/api/plants' && req.method === 'POST') {
    if (!isValidAdmin(req)) {
      return sendJson(res, 401, { error: 'Admin password required' });
    }
    readBody(req, body => {
      try {
        const parsed = JSON.parse(body);
        if (!Array.isArray(parsed)) return sendJson(res, 400, { error: 'Expected array' });
        fs.writeFile(DATA_FILE, JSON.stringify(parsed, null, 2), 'utf8', err => {
          if (err) return sendJson(res, 500, { error: 'Write failed' });
          sendJson(res, 200, { ok: true });
        });
      } catch {
        sendJson(res, 400, { error: 'Invalid JSON' });
      }
    });
    return;
  }

  if (urlPath.startsWith('/api/photos/')) {
    const uid = decodeURIComponent(urlPath.slice('/api/photos/'.length)).replace(/[^A-Za-z0-9_-]/g, '');
    if (!uid) return sendJson(res, 400, { error: 'Invalid plant id' });
    const photoPath = path.join(PHOTOS_DIR, uid + '.jpg');

    if (req.method === 'GET') {
      return fs.readFile(photoPath, (err, buf) => {
        if (err) {
          res.writeHead(404);
          return res.end('No photo');
        }
        res.writeHead(200, {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'no-cache'
        });
        res.end(buf);
      });
    }

    if (req.method === 'POST') {
      if (!isValidAdmin(req)) {
        return sendJson(res, 401, { error: 'Admin password required' });
      }
      return readBody(req, body => {
        try {
          const { image } = JSON.parse(body || '{}');
          const match = typeof image === 'string' && image.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
          if (!match) {
            return sendJson(res, 400, { error: 'Invalid image data' });
          }
          const buf = Buffer.from(match[2], 'base64');
          if (!buf.length || buf.length > 5 * 1024 * 1024) {
            return sendJson(res, 400, { error: 'Image too large or empty' });
          }
          fs.writeFile(photoPath, buf, err => {
            if (err) return sendJson(res, 500, { error: 'Failed to save photo' });
            sendJson(res, 200, { ok: true, url: `/api/photos/${uid}?t=${Date.now()}` });
          });
        } catch {
          sendJson(res, 400, { error: 'Invalid JSON' });
        }
      });
    }

    if (req.method === 'DELETE') {
      if (!isValidAdmin(req)) {
        return sendJson(res, 401, { error: 'Admin password required' });
      }
      return fs.unlink(photoPath, () => sendJson(res, 200, { ok: true }));
    }
  }

  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.resolve(DIR, rel);
  if (!filePath.startsWith(path.resolve(DIR))) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

/* ---------- HTTPS ---------- */
// Reads the first file that exists (accepts both dotted and underscored names).
function readCert(...names) {
  for (const n of names) {
    const p = path.join(CERT_DIR, n);
    if (fs.existsSync(p)) return fs.readFileSync(p);
  }
  throw new Error('Missing certificate file: ' + names.join(' or ') + ' in ' + CERT_DIR);
}

let sslOptions;
try {
  sslOptions = {
    key: readCert('uniflora.work.gd.key', 'uniflora_work_gd.key'),
    cert: readCert('uniflora.work.gd.cer', 'uniflora_work_gd.cer'),
    ca: readCert('ca.cer')
  };
} catch (e) {
  console.error(e.message);
  console.error('HTTPS disabled. Serving plain HTTP on port 3000 for testing only.');
  http.createServer(handleRequest).listen(3000, '0.0.0.0', () => {
    console.log('UniFlora (HTTP only) on http://0.0.0.0:3000');
  });
}

if (sslOptions) {
  https.createServer(sslOptions, handleRequest).listen(HTTPS_PORT, '0.0.0.0', () => {
    console.log(`UniFlora HTTPS running on https://0.0.0.0:${HTTPS_PORT}`);
  });

  // Redirect all plain-HTTP traffic to HTTPS
  http.createServer((req, res) => {
    const host = (req.headers.host || 'uniflora.work.gd').split(':')[0];
    res.writeHead(301, { Location: `https://${host}${req.url || '/'}` });
    res.end();
  }).listen(HTTP_PORT, '0.0.0.0');
}
