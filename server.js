const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const HTTPS_PORT = 443;
const HTTP_PORT = 80;
const DIR = __dirname;
const CERT_DIR = path.join(DIR, 'uniflora.work.gd');
const DATA_FILE = path.join(DIR, 'plants.json');
const CONFIG_FILE = path.join(DIR, 'config.json');
const MAP_FILE = path.join(DIR, 'map.json');
const PHOTOS_DIR = path.join(DIR, 'photos');
const BACKUP_DIR = path.join(DIR, 'backups');
const DELETED_PHOTOS_DIR = path.join(BACKUP_DIR, 'deleted-photos');
const MAP_BACKUP_DIR = path.join(BACKUP_DIR, 'map');
const KEEP_BACKUPS = 20;
const KEEP_DELETED_PHOTOS = 50;
const MAX_PHOTOS = 12; // photos per plant / field
const photoFile = (uid, n) => path.join(PHOTOS_DIR, n === 1 ? uid + '.jpg' : `${uid}.${n}.jpg`);
// version stamp of a photo = its file time; it goes into the URL (?v=...) so a replaced photo gets a new URL
function photoVer(uid, n) { try { return Math.round(fs.statSync(photoFile(uid, n)).mtimeMs); } catch { return 0; } }
function photoSlots(uid) {
  const out = [];
  for (let n = 1; n <= MAX_PHOTOS; n++) if (fs.existsSync(photoFile(uid, n))) out.push(n);
  return out;
}

/* ---------- secrets: environment variable or a .env file (never served) ---------- */
function loadDotEnv() {
  try {
    const raw = fs.readFileSync(path.join(DIR, '.env'), 'utf8');
    raw.split(/\r?\n/).forEach(line => {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || line.trim().startsWith('#')) return;
      let val = m[2];
      if (/^(".*"|'.*')$/.test(val)) val = val.slice(1, -1);
      if (process.env[m[1]] === undefined) process.env[m[1]] = val;
    });
  } catch (e) { /* no .env file: fine */ }
}
loadDotEnv();
const ADMIN_PASSWORD = process.env.UNIFLORA_ADMIN_PASSWORD || '';
if (!ADMIN_PASSWORD) {
  console.error('UNIFLORA_ADMIN_PASSWORD is not set.');
  console.error('PowerShell:  $env:UNIFLORA_ADMIN_PASSWORD = "your-password"; node server.js');
  console.error('or create a .env file next to server.js containing:  UNIFLORA_ADMIN_PASSWORD=your-password');
  process.exit(1);
}
const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const ADMIN_HASH = sha(ADMIN_PASSWORD);
const passwordOk = given => typeof given === 'string' && crypto.timingSafeEqual(sha(given), ADMIN_HASH);

[PHOTOS_DIR, BACKUP_DIR, DELETED_PHOTOS_DIR, MAP_BACKUP_DIR].forEach(d => fs.mkdirSync(d, { recursive: true }));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
};

/* ---------- browser caching ----------
   no-cache = the browser may keep a copy but must ask the server first; an unchanged file
   comes back as a tiny "304 Not Modified" (ETag), so edits show up immediately and nothing is re-downloaded. */
const APP_MAX_AGE_SECONDS = 0;   // app.js + styles.css: 0 = always check (best while you are still editing); try 3600 once stable
const LIB_MAX_AGE_SECONDS = 86400; // qrcode.js and static images: 1 day
const CACHE_HTML = 'no-cache';
const CACHE_APP = APP_MAX_AGE_SECONDS > 0 ? `public, max-age=${APP_MAX_AGE_SECONDS}` : 'no-cache';
const CACHE_LIB = `public, max-age=${LIB_MAX_AGE_SECONDS}`;
const CACHE_API = 'no-cache';
const CACHE_PHOTO_VERSIONED = 'public, max-age=31536000, immutable'; // URL carries ?v=<file time>, so it can never be stale
function staticCacheControl(rel) {
  const f = path.basename(rel).toLowerCase();
  if (f === 'index.html') return CACHE_HTML;
  if (f === 'app.js' || f === 'styles.css') return CACHE_APP;
  if (f === 'qrcode.js' || /\.(jpe?g|png|webp|ico|svg)$/.test(f)) return CACHE_LIB;
  return 'no-cache';
}
const etagMatches = (req, etag) => String(req.headers['if-none-match'] || '').split(',').some(t => t.trim() === etag || t.trim() === 'W/' + etag || 'W/' + t.trim() === etag);
const fileEtag = st => `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;

/* ---------- helpers ---------- */
// JSON for GET requests: revalidated with an ETag so an unchanged answer costs a 304 instead of the whole body
function sendJsonCached(req, res, data) {
  const body = JSON.stringify(data);
  const etag = 'W/"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 20) + '"';
  const headers = { 'Cache-Control': CACHE_API, ETag: etag };
  if (etagMatches(req, etag)) { res.writeHead(304, headers); return res.end(); }
  res.writeHead(200, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}
function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

// Reads a request body with a size cap (413 if exceeded).
function readBody(req, res, limit, cb) {
  let body = '', size = 0, done = false;
  req.on('data', chunk => {
    if (done) return;
    size += chunk.length;
    if (size > limit) {
      done = true;
      sendJson(res, 413, { error: 'Request too large' });
      req.destroy();
      return;
    }
    body += chunk;
  });
  req.on('end', () => { if (!done) { done = true; cb(body); } });
}

// Write to a temp file, then rename over the target: a crash never leaves half a file.
function writeAtomic(file, data) {
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function stamp() {
  const d = new Date(), p = (n, l = 2) => String(n).padStart(l, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`;
}

function prune(dir, keep) {
  try {
    const files = fs.readdirSync(dir).filter(f => !f.endsWith('.tmp') && fs.statSync(path.join(dir, f)).isFile()).sort();
    files.slice(0, Math.max(0, files.length - keep)).forEach(f => fs.unlinkSync(path.join(dir, f)));
  } catch (e) { /* best effort */ }
}

function backupPlants() {
  if (!fs.existsSync(DATA_FILE)) return;
  fs.copyFileSync(DATA_FILE, path.join(BACKUP_DIR, `plants-${stamp()}.json`));
  prune(BACKUP_DIR, KEEP_BACKUPS);
}

/* ---------- simple in-memory, per-IP rate limiting ---------- */
const buckets = new Map();
const clientIp = req => req.socket.remoteAddress || 'unknown';
function hit(req, name, windowMs) {
  const key = name + ':' + clientIp(req), now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.reset) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.n++;
  return b.n;
}
function count(req, name) {
  const b = buckets.get(name + ':' + clientIp(req));
  return b && Date.now() <= b.reset ? b.n : 0;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k);
}, 60000).unref();

const MAX_FAILED_LOGINS = 10, FAIL_WINDOW = 15 * 60 * 1000;
const MAX_WRITES = 120, WRITE_WINDOW = 60 * 1000;

// true if the request may continue; otherwise a response has already been sent
function adminGate(req, res) {
  if (count(req, 'fail') >= MAX_FAILED_LOGINS) {
    sendJson(res, 429, { error: 'Too many failed attempts. Try again in 15 minutes.' });
    return false;
  }
  if (hit(req, 'write', WRITE_WINDOW) > MAX_WRITES) {
    sendJson(res, 429, { error: 'Too many requests. Slow down.' });
    return false;
  }
  if (!passwordOk(req.headers['x-admin-password'])) {
    hit(req, 'fail', FAIL_WINDOW);
    sendJson(res, 401, { error: 'Admin password required' });
    return false;
  }
  return true;
}

/* ---------- static files: allow-list, so secrets and data are never served ---------- */
const BLOCKED_DIRS = new Set(['backups', 'node_modules', 'photos', path.basename(CERT_DIR).toLowerCase()]);
function staticAllowed(rel) {
  const parts = rel.split(/[\\/]+/).filter(Boolean);
  if (!parts.length) return false;
  if (parts.some(p => p.startsWith('.'))) return false;
  if (parts.slice(0, -1).some(p => BLOCKED_DIRS.has(p.toLowerCase()))) return false;
  const file = parts[parts.length - 1];
  if (/^server.*\.js$/i.test(file)) return false;
  return Object.prototype.hasOwnProperty.call(MIME, path.extname(file).toLowerCase());
}

/* ---------- campus map layout (grass, roads, buildings, labels) ---------- */
const MAP_W = 1051, MAP_H = 893;
const MAP_TYPES = new Set(['grass', 'road', 'building', 'label']);
const MAP_FILLS = new Set(['tr', 'cr', 'st', 'or', 'pl', 'dr', 'fg', 'fr', 'wt', 'sa', 'hg', 'pk']);
const MAP_BSTYLES = new Set(['acad', 'house', 'mosque', 'lab', 'gh', 'sports', 'shed', 'tank']);
const MAP_RSTYLES = new Set(['main', 'street', 'lane', 'foot', 'cycle', 'dirt', 'canal']);
const MAP_MIN_PTS = { grass: 3, building: 3, road: 2, label: 1 };
const MAP_MAX_ELEMENTS = 500, MAP_MAX_PTS = 300;
// Returns a cleaned element list, or throws Error with a message for the admin.
function cleanMapElements(list) {
  if (!Array.isArray(list)) throw new Error('Expected an elements array');
  if (list.length > MAP_MAX_ELEMENTS) throw new Error('Too many map elements (max ' + MAP_MAX_ELEMENTS + ')');
  const num = (n, lo, hi) => typeof n === 'number' && isFinite(n) && n >= lo && n <= hi;
  return list.map((el, i) => {
    if (!el || typeof el !== 'object' || !MAP_TYPES.has(el.type)) throw new Error('Element ' + (i + 1) + ' has an invalid type');
    const pts = Array.isArray(el.pts) ? el.pts : [];
    if (pts.length < MAP_MIN_PTS[el.type] || pts.length > MAP_MAX_PTS) throw new Error('Element ' + (i + 1) + ' has an invalid number of points');
    const clean = {
      id: String(el.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || ('e' + Date.now().toString(36) + i),
      type: el.type,
      name: String(el.name || '').replace(/[<>&"]/g, '').trim().slice(0, 60),
      pts: pts.map(q => {
        if (!Array.isArray(q) || !num(q[0], -50, MAP_W + 50) || !num(q[1], -50, MAP_H + 50)) throw new Error('Element ' + (i + 1) + ' has an invalid point');
        return [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10];
      })
    };
    if (el.type === 'label') clean.pts = clean.pts.slice(0, 1);
    if (el.type === 'grass') clean.fill = MAP_FILLS.has(el.fill) ? el.fill : 'st';
    if (el.type === 'building') clean.bs = MAP_BSTYLES.has(el.bs) ? el.bs : 'acad';
    if (el.type === 'road') { clean.rs = MAP_RSTYLES.has(el.rs) ? el.rs : 'street'; clean.w = num(el.w, 2, 30) ? el.w : 9; }
    return clean;
  });
}

function handleRequest(req, res) {
  const urlPath = (req.url || '/').split('?')[0];

  /* login */
  if (urlPath === '/api/login' && req.method === 'POST') {
    if (count(req, 'fail') >= MAX_FAILED_LOGINS) {
      return sendJson(res, 429, { error: 'Too many failed attempts. Try again in 15 minutes.' });
    }
    return readBody(req, res, 2000, body => {
      try {
        const { password } = JSON.parse(body || '{}');
        if (passwordOk(password)) return sendJson(res, 200, { ok: true });
        hit(req, 'fail', FAIL_WINDOW);
        return sendJson(res, 401, { error: 'Wrong admin password' });
      } catch {
        return sendJson(res, 400, { error: 'Invalid request' });
      }
    });
  }

  /* plants */
  if (urlPath === '/api/plants' && req.method === 'GET') {
    return fs.readFile(DATA_FILE, 'utf8', (err, raw) => {
      if (err) return sendJsonCached(req, res, []);
      try {
        sendJsonCached(req, res, JSON.parse(raw));
      } catch {
        sendJson(res, 500, { error: 'Invalid plants.json. Restore a copy from the backups folder.' });
      }
    });
  }

  if (urlPath === '/api/plants' && req.method === 'POST') {
    if (!adminGate(req, res)) return;
    return readBody(req, res, 5 * 1024 * 1024, body => {
      try {
        const parsed = JSON.parse(body);
        if (!Array.isArray(parsed) || !parsed.every(p => p && typeof p === 'object' && !Array.isArray(p))) {
          return sendJson(res, 400, { error: 'Expected an array of plant objects' });
        }
        const next = JSON.stringify(parsed, null, 2);
        let current = null;
        try { current = fs.readFileSync(DATA_FILE, 'utf8'); } catch (e) { /* first save */ }
        if (current !== next) {
          backupPlants();
          writeAtomic(DATA_FILE, next);
        }
        sendJson(res, 200, { ok: true });
      } catch (e) {
        sendJson(res, e instanceof SyntaxError ? 400 : 500, { error: e instanceof SyntaxError ? 'Invalid JSON' : 'Write failed' });
      }
    });
  }

  /* shared settings (GPS calibration) */
  if (urlPath === '/api/config' && req.method === 'GET') {
    return fs.readFile(CONFIG_FILE, 'utf8', (err, raw) => {
      if (err) return sendJsonCached(req, res, {});
      try { sendJsonCached(req, res, JSON.parse(raw)); } catch { sendJson(res, 200, {}); }
    });
  }

  if (urlPath === '/api/config' && req.method === 'POST') {
    if (!adminGate(req, res)) return;
    return readBody(req, res, 20 * 1024, body => {
      try {
        const { geo } = JSON.parse(body || '{}');
        const pt = q => q && [q.x, q.y, q.lat, q.lng].every(n => typeof n === 'number' && isFinite(n));
        if (!geo || !pt(geo.a) || !pt(geo.b)) return sendJson(res, 400, { error: 'Invalid calibration data' });
        const clean = { a: { x: geo.a.x, y: geo.a.y, lat: geo.a.lat, lng: geo.a.lng }, b: { x: geo.b.x, y: geo.b.y, lat: geo.b.lat, lng: geo.b.lng } };
        writeAtomic(CONFIG_FILE, JSON.stringify({ geo: clean }, null, 2));
        sendJson(res, 200, { ok: true });
      } catch (e) {
        sendJson(res, e instanceof SyntaxError ? 400 : 500, { error: e instanceof SyntaxError ? 'Invalid JSON' : 'Write failed' });
      }
    });
  }

  /* campus map layout */
  if (urlPath === '/api/map' && req.method === 'GET') {
    return fs.readFile(MAP_FILE, 'utf8', (err, raw) => {
      if (err) return sendJsonCached(req, res, { elements: [] });
      try { sendJsonCached(req, res, JSON.parse(raw)); } catch { sendJson(res, 200, { elements: [] }); }
    });
  }

  if (urlPath === '/api/map' && req.method === 'POST') {
    if (!adminGate(req, res)) return;
    return readBody(req, res, 1024 * 1024, body => {
      try {
        const { elements } = JSON.parse(body || '{}');
        const clean = cleanMapElements(elements);
        if (fs.existsSync(MAP_FILE)) {
          fs.copyFileSync(MAP_FILE, path.join(MAP_BACKUP_DIR, `map-${stamp()}.json`));
          prune(MAP_BACKUP_DIR, KEEP_BACKUPS);
        }
        writeAtomic(MAP_FILE, JSON.stringify({ elements: clean }, null, 2));
        sendJson(res, 200, { ok: true, elements: clean });
      } catch (e) {
        if (e instanceof SyntaxError) return sendJson(res, 400, { error: 'Invalid JSON' });
        sendJson(res, e && e.message && !/ENOENT|EACCES|EPERM/.test(e.message) ? 400 : 500, { error: e && e.message ? e.message : 'Write failed' });
      }
    });
  }

  /* photos: several per plant. Slot 1 is <uid>.jpg (so existing photos keep working); slots 2 and up are <uid>.<n>.jpg */
  if (urlPath.startsWith('/api/photos/')) {
    let parts;
    try { parts = urlPath.slice('/api/photos/'.length).split('/').map(decodeURIComponent); } catch { parts = []; }
    const uid = (parts[0] || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!uid) return sendJson(res, 400, { error: 'Invalid plant id' });
    const sub = parts[1];
    if (parts.length > 2 || (sub !== undefined && sub !== 'list' && !/^\d{1,2}$/.test(sub))) return sendJson(res, 400, { error: 'Invalid photo' });
    const slot = (sub === undefined || sub === 'list') ? null : parseInt(sub, 10);
    if (slot !== null && (slot < 1 || slot > MAX_PHOTOS)) return sendJson(res, 400, { error: 'Invalid photo number' });

    if (req.method === 'GET') {
      if (sub === 'list') {
        const slots = photoSlots(uid), v = {};
        slots.forEach(k => { v[k] = photoVer(uid, k); });
        return sendJsonCached(req, res, { slots, max: MAX_PHOTOS, v });
      }
      const n = slot || photoSlots(uid)[0] || 1;
      const file = photoFile(uid, n);
      return fs.stat(file, (serr, st) => {
        if (serr) {
          res.writeHead(404, { 'Cache-Control': 'no-store' });
          return res.end('No photo');
        }
        // ?v=<file time> that matches the current file -> safe to keep for a year; anything else must be re-checked
        const asked = new URLSearchParams((req.url.split('?')[1]) || '').get('v');
        const versioned = slot !== null && asked !== null && asked === String(Math.round(st.mtimeMs));
        const etag = fileEtag(st);
        const headers = { 'Cache-Control': versioned ? CACHE_PHOTO_VERSIONED : 'no-cache', ETag: etag, 'Last-Modified': st.mtime.toUTCString() };
        if (etagMatches(req, etag)) { res.writeHead(304, headers); return res.end(); }
        fs.readFile(file, (err, buf) => {
          if (err) {
            res.writeHead(404, { 'Cache-Control': 'no-store' });
            return res.end('No photo');
          }
          res.writeHead(200, { ...headers, 'Content-Type': 'image/jpeg' });
          res.end(buf);
        });
      });
    }

    if (req.method === 'POST') {
      if (!adminGate(req, res)) return;
      return readBody(req, res, 8 * 1024 * 1024, body => {
        try {
          const { image } = JSON.parse(body || '{}');
          const match = typeof image === 'string' && image.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
          if (!match) return sendJson(res, 400, { error: 'Invalid image data' });
          const buf = Buffer.from(match[2], 'base64');
          if (!buf.length || buf.length > 5 * 1024 * 1024) {
            return sendJson(res, 400, { error: 'Image too large or empty' });
          }
          let n = slot;
          if (n === null) {
            const used = new Set(photoSlots(uid));
            for (let k = 1; k <= MAX_PHOTOS; k++) if (!used.has(k)) { n = k; break; }
            if (n === null) return sendJson(res, 400, { error: 'Photo limit reached (' + MAX_PHOTOS + ' per item)' });
          }
          writeAtomic(photoFile(uid, n), buf);
          sendJson(res, 200, { ok: true, n, url: `/api/photos/${uid}/${n}?v=${photoVer(uid, n)}` });
        } catch (e) {
          sendJson(res, e instanceof SyntaxError ? 400 : 500, { error: e instanceof SyntaxError ? 'Invalid JSON' : 'Failed to save photo' });
        }
      });
    }

    if (req.method === 'DELETE') {
      if (!adminGate(req, res)) return;
      // move to backups instead of destroying; no photo number = remove every photo of this item
      const targets = slot !== null ? [slot] : photoSlots(uid);
      targets.forEach(n => {
        try {
          if (fs.existsSync(photoFile(uid, n))) fs.renameSync(photoFile(uid, n), path.join(DELETED_PHOTOS_DIR, `${uid}-${n}-${stamp()}.jpg`));
        } catch (e) { /* ignore */ }
      });
      prune(DELETED_PHOTOS_DIR, KEEP_DELETED_PHOTOS);
      return sendJson(res, 200, { ok: true });
    }

    res.writeHead(405, { Allow: 'GET, POST, DELETE' });
    return res.end('Method not allowed');
  }

  if (urlPath.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' });

  /* static files */
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end('Method not allowed');
  }
  let rel;
  try { rel = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath).replace(/^\/+/, ''); } catch { rel = ''; }
  const filePath = path.resolve(DIR, rel);
  if (!rel || !filePath.startsWith(path.resolve(DIR) + path.sep) || !staticAllowed(path.relative(DIR, filePath))) {
    res.writeHead(404);
    return res.end('Not found');
  }

  fs.stat(filePath, (serr, st) => {
    if (serr || !st.isFile()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    const etag = fileEtag(st);
    const headers = { 'Cache-Control': staticCacheControl(rel), ETag: etag, 'Last-Modified': st.mtime.toUTCString(), 'X-Content-Type-Options': 'nosniff' };
    if (etagMatches(req, etag)) { res.writeHead(304, headers); return res.end(); }
    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404);
        return res.end('Not found');
      }
      res.writeHead(200, { ...headers, 'Content-Type': MIME[ext] });
      res.end(req.method === 'HEAD' ? undefined : content);
    });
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
