/**
 * Smart AI Local Development & Production Node Server
 * Zero external dependencies — serves the static website AND mounts
 * the exact same Cloudflare Pages Functions on /api/*.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { onRequestPost as agentPost } from './functions/api/agent.js';
import { onRequestGet as availabilityGet } from './functions/api/availability.js';
import { onRequestPost as bookPost } from './functions/api/book.js';
import { onRequestGet as bookingsGet } from './functions/api/bookings.js';
import { onRequestPost as cancelPost } from './functions/api/cancel.js';
import { onRequestPost as reschedulePost } from './functions/api/reschedule.js';
import { onRequestPost as ttsPost } from './functions/api/tts.js';
import { onRequestGet as healthGet } from './functions/api/health.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, 'public');

function loadDotEnv(filePath) {
  const loaded = {};
  if (!fs.existsSync(filePath)) return loaded;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key) loaded[key] = val;
  }
  return loaded;
}

const fileEnv = loadDotEnv(path.join(__dirname, '.env'));
const ENV = { ...fileEnv, ...process.env };
// Prefer explicit .env values over empty or dummy environment vars
for (const [k, v] of Object.entries(fileEnv)) {
  if (v && (!process.env[k] || process.env[k].trim() === '')) {
    ENV[k] = v;
  }
}

const PORT = Number(ENV.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2',
};

const BLOCKED_PREFIXES = ['/functions', '/.env', '/.git', '/server.mjs', '/package.json'];

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return true;
  }

  let handler = null;
  if (pathname === '/api/agent' && method === 'POST') handler = agentPost;
  else if (pathname === '/api/availability' && method === 'GET') handler = availabilityGet;
  else if (pathname === '/api/book' && method === 'POST') handler = bookPost;
  else if (pathname === '/api/bookings' && method === 'GET') handler = bookingsGet;
  else if (pathname === '/api/cancel' && method === 'POST') handler = cancelPost;
  else if (pathname === '/api/reschedule' && method === 'POST') handler = reschedulePost;
  else if (pathname === '/api/tts' && method === 'POST') handler = ttsPost;
  else if (pathname === '/api/health' && method === 'GET') handler = healthGet;

  if (!handler) {
    if (pathname.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'API route not found' }));
      return true;
    }
    return false;
  }

  try {
    const bodyBuf = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req);
    const webReq = new Request(url.toString(), {
      method,
      headers: req.headers,
      body: bodyBuf && bodyBuf.length > 0 ? bodyBuf : undefined,
    });
    const webRes = await handler({ request: webReq, env: ENV });
    const headers = Object.fromEntries(webRes.headers.entries());
    res.writeHead(webRes.status, headers);
    const outBuf = Buffer.from(await webRes.arrayBuffer());
    res.end(outBuf);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: err?.message || 'Internal server error' }));
  }
  return true;
}

function serveStatic(req, res, url) {
  let reqPath;
  try {
    reqPath = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  // Security guard against sensitive files or traversal
  const lower = reqPath.toLowerCase();
  if (BLOCKED_PREFIXES.some((p) => lower === p || lower.startsWith(p + '/'))) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }

  let candidate = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  let absPath = path.resolve(ROOT, candidate);

  if (!absPath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  // Match Cloudflare Pages clean extensionless URLs (e.g. /pricing -> pricing.html)
  if (!fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
    const htmlCandidate = absPath + '.html';
    if (fs.existsSync(htmlCandidate) && fs.statSync(htmlCandidate).isFile()) {
      absPath = htmlCandidate;
    } else {
      const notFound = path.join(ROOT, '404.html');
      if (fs.existsSync(notFound)) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(notFound).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
      return;
    }
  }

  const ext = path.extname(absPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
  fs.createReadStream(absPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (await handleApi(req, res, url)) return;
  serveStatic(req, res, url);
});

server.listen(PORT, '127.0.0.1', () => {
  const calReady = Boolean((ENV.CAL_API_KEY || '').trim());
  console.log(`Smart AI website + Voice Agent running at http://localhost:${PORT}`);
  console.log(`Cal.com live booking API: ${calReady ? 'CONNECTED' : 'NOT CONFIGURED'} (eventTypeId=${ENV.CAL_EVENT_TYPE_ID || 2715371})`);
});
