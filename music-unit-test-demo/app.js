
// Whole lot of shit that was generated, main use for this is runs the backend server and processes requests

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, randomUUID } = require('node:crypto');
const {
  MAX_MP3_BYTES, hashPassword, authenticate, validateUpload
} = require('./logic');

const PUBLIC = path.join(__dirname, 'public');
const STORAGE = path.join(__dirname, 'uploads');
const DEMO_USER = 'demo';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'DemoPass123!';
const SESSION_MS = 60 * 60 * 1000;
// Saved uploads are named "<36-char UUID>-<safe name>.mp3".
const SAVED_FILE_PATTERN = /^[0-9a-f-]{36}-[a-zA-Z0-9._-]+\.mp3$/;
const UUID_PREFIX_LENGTH = 37; // 36-character UUID plus the dash
const AUDIO_PREFIX = '/api/audio/';
// Files the browser is allowed to load from the public folder, with their content types.
const STATIC_FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/client.js': ['client.js', 'application/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8']
};

// Read the full request body into a Buffer, throwing a 413 error if it exceeds maxBytes.
async function readBody(req, maxBytes) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > maxBytes) {
      const error = new Error('Request is too large.');
      error.status = 413;
      throw error;
    }
    parts.push(part);
  }
  return Buffer.concat(parts);
}

// Send a JSON response with the given status code and no caching.
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

// Decode a URL-encoded string, returning null if it is not valid.
function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

// Add security headers that tell the browser to block common attacks.
function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('Referrer-Policy', 'no-referrer');
}

// Log every request with its status code and how long it took, once the response is sent.
function logRequest(req, res, url) {
  const start = Date.now();
  res.on('finish', () => console.log(`${req.method} ${url.pathname} -> ${res.statusCode} (${Date.now() - start}ms)`));
}

// Get the session token from the request's cookie header, or null if there isn't one.
function getSessionToken(req) {
  const cookie = (req.headers.cookie || '').split(';').map(s => s.trim())
    .find(s => s.startsWith('session='));
  return cookie ? cookie.slice('session='.length) : null;
}

// Return true if the token belongs to a session that hasn't expired. Expired sessions are removed.
function checkSession(sessions, token) {
  const isLoggedIn = Boolean(token && (sessions.get(token) || 0) > Date.now());
  // Forget sessions that have expired so they don't build up in memory.
  if (token && !isLoggedIn) sessions.delete(token);
  return isLoggedIn;
}

// Send one of the public files (page, script or stylesheet).
async function serveStatic(res, pathname) {
  const [file, type] = STATIC_FILES[pathname];
  const body = await fs.readFile(path.join(PUBLIC, file));
  res.writeHead(200, { 'Content-Type': type });
  res.end(body);
}

// POST /api/login: check the username and password, then start a session.
async function handleLogin(req, res, ctx) {
  let info;
  try {
    info = JSON.parse((await readBody(req, 4096)).toString('utf8'));
  } catch {
    return json(res, 400, { error: 'Invalid login request.' });
  }
  if (!authenticate(info?.username, info?.password, ctx.account)) {
    console.log(`[login] failed for ${JSON.stringify(info?.username)} from ${req.socket.remoteAddress}`);
    return json(res, 401, { error: 'Incorrect username or password.' });
  }
  const session = randomBytes(32).toString('hex');
  ctx.sessions.set(session, Date.now() + SESSION_MS);
  const secure = req.socket.encrypted ? '; Secure' : '';
  res.setHeader('Set-Cookie', `session=${session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`);
  console.log(`[login] ${JSON.stringify(info.username)} logged in`);
  return json(res, 200, { message: 'Logged in.' });
}

// POST /api/logout: end the session and clear the cookie.
function handleLogout(req, res, ctx) {
  if (ctx.token) ctx.sessions.delete(ctx.token);
  console.log('[logout] session ended');
  res.setHeader('Set-Cookie', 'session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  return json(res, 200, { message: 'Logged out.' });
}

// GET /api/session: tell the browser whether the user is logged in.
function handleSession(req, res, ctx) {
  return json(res, 200, { loggedIn: ctx.isLoggedIn });
}

// POST /api/upload: check and save an uploaded MP3.
async function handleUpload(req, res, ctx) {
  if (req.headers['content-type'] !== 'audio/mpeg') {
    return json(res, 400, { error: 'Please select an MP3.' });
  }
  // Check the filename header first so a bad name is rejected before reading the file.
  const fileName = safeDecode(req.headers['x-filename'] || '');
  if (fileName === null) return json(res, 400, { error: 'Invalid filename.' });

  const body = await readBody(req, MAX_MP3_BYTES + 1);
  console.log(`[upload] received ${body.length} bytes`);
  const result = validateUpload(fileName, body);
  if (!result.ok) {
    console.log(`[upload] rejected "${fileName}": ${result.error}`);
    return json(res, 400, { error: result.error });
  }

  const savedName = `${randomUUID()}-${result.fileName}`;
  await fs.writeFile(path.join(ctx.uploadDir, savedName), body, { flag: 'wx' });
  console.log(`[upload] saved "${fileName}" as ${savedName}`);
  return json(res, 201, { message: 'MP3 saved.', fileName: result.fileName });
}

// GET /api/files: list the saved MP3s.
async function handleFileList(req, res, ctx) {
  const names = await fs.readdir(ctx.uploadDir);
  const files = names.filter(n => SAVED_FILE_PATTERN.test(n))
    .map(id => ({ id, name: id.slice(UUID_PREFIX_LENGTH) }));
  console.log(`[files] listed ${files.length} file(s)`);
  return json(res, 200, { files });
}

// GET /api/audio/<id>: send one saved MP3 so the browser can play it.
async function handleAudio(req, res, ctx) {
  const id = safeDecode(ctx.url.pathname.slice(AUDIO_PREFIX.length));
  if (id === null || !SAVED_FILE_PATTERN.test(id)) {
    return json(res, 400, { error: 'Invalid file name.' });
  }
  let file;
  try {
    file = await fs.readFile(path.join(ctx.uploadDir, id));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.log(`[audio] not found: ${id}`);
    return json(res, 404, { error: 'File not found.' });
  }
  res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' });
  console.log(`[audio] streaming ${id}`);
  return res.end(file);
}

// Routes anyone can use, keyed by "METHOD /path".
const PUBLIC_ROUTES = {
  'POST /api/login': handleLogin,
  'POST /api/logout': handleLogout,
  'GET /api/session': handleSession
};

// Routes that need a logged-in user, keyed by "METHOD /path".
const PROTECTED_ROUTES = {
  'POST /api/upload': handleUpload,
  'GET /api/files': handleFileList
};

// Pick the right handler for a request, or answer 401/404.
async function routeRequest(req, res, ctx) {
  const { pathname } = ctx.url;
  const routeKey = `${req.method} ${pathname}`;

  if (req.method === 'GET' && Object.hasOwn(STATIC_FILES, pathname)) return serveStatic(res, pathname);
  if (Object.hasOwn(PUBLIC_ROUTES, routeKey)) return PUBLIC_ROUTES[routeKey](req, res, ctx);
  if (!pathname.startsWith('/api/')) return json(res, 404, { error: 'Page not found.' });

  // All MP3 routes require a successful login.
  if (!ctx.isLoggedIn) {
    console.log(`[auth] blocked ${req.method} ${pathname} (not logged in)`);
    return json(res, 401, { error: 'Please log in first.' });
  }
  if (Object.hasOwn(PROTECTED_ROUTES, routeKey)) return PROTECTED_ROUTES[routeKey](req, res, ctx);
  if (req.method === 'GET' && pathname.startsWith(AUDIO_PREFIX)) return handleAudio(req, res, ctx);
  return json(res, 404, { error: 'Page not found.' });
}

// Log an error and send an error response, so server problems are not hidden behind "Server error."
function handleError(req, res, url, error) {
  const tooLarge = error.status === 413;
  if (tooLarge) console.log(`[upload] rejected: request larger than ${MAX_MP3_BYTES} bytes`);
  else console.error(`[error] ${req.method} ${url.pathname}:`, error);
  if (res.headersSent) return res.end();
  return json(res, error.status ?? 500, { error: tooLarge ? 'File too large.' : 'Server error.' });
}

// Build the HTTP server: sets up the demo account, in-memory sessions and all routes.
function createApp({ uploadDir = STORAGE } = {}) {
  // A single demo user and short-lived sessions kept in memory.
  const account = { username: DEMO_USER, passwordHash: hashPassword(DEMO_PASSWORD) };
  const sessions = new Map();
  // Create the uploads folder once, when the server starts. Requests wait for it to finish.
  const uploadDirReady = fs.mkdir(uploadDir, { recursive: true });
  uploadDirReady.catch(() => {}); // A failure is reported by the request that awaits it, not as a crash.

  // Handle every incoming request: add security headers, check the session, then route it.
  return http.createServer(async (req, res) => {
    setSecurityHeaders(res);
    const url = new URL(req.url, 'http://localhost');
    logRequest(req, res, url);
    const token = getSessionToken(req);
    const ctx = { url, token, isLoggedIn: checkSession(sessions, token), account, sessions, uploadDir };

    try {
      await uploadDirReady;
      await routeRequest(req, res, ctx);
    } catch (error) {
      handleError(req, res, url, error);
    }
  });
}

if (require.main === module) {
  const server = createApp();
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => {
    console.log(`Open http://localhost:${port}`);
    console.log(`Demo login: ${DEMO_USER} / ${DEMO_PASSWORD}`);
    console.log(`Uploads folder: ${STORAGE}`);
  });
}

module.exports = { createApp };
