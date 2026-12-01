'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const rooms = new Map();
const attempts = new Map();
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon'
};

function safeOrigin(origin, host) {
  if (!origin) return false;
  let url;
  try { url = new URL(origin); } catch { return false; }
  if (!['http:', 'https:'].includes(url.protocol)) return false;
  if (url.host === host || url.hostname === 'localhost' || url.hostname === '127.0.0.1') return true;
  return ['.manus.computer', '.manus.space', '.manus.com'].some(suffix => url.hostname.endsWith(suffix));
}
function sendFrame(socket, opcode, data = Buffer.alloc(0)) {
  if (socket.destroyed || !socket.writable) return;
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(data);
  let header;
  if (payload.length < 126) { header = Buffer.from([0x80 | opcode, payload.length]); }
  else { header = Buffer.alloc(4); header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(payload.length, 2); }
  socket.write(Buffer.concat([header, payload]));
}
function sendJson(client, data) { sendFrame(client.socket, 1, JSON.stringify(data)); }
function closeSocket(socket) { if (!socket.destroyed) sendFrame(socket, 8); socket.end(); }
function rejectUpgrade(socket, status, message) {
  if (!socket.destroyed) socket.end(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

function allowedAttempt(ip) {
  const now = Date.now();
  let record = attempts.get(ip);
  if (!record || now - record.start > 60000) record = { start: now, count: 0 };
  record.count += 1; attempts.set(ip, record);
  if (attempts.size > 2000) for (const [key, value] of attempts) if (now - value.start > 60000) attempts.delete(key);
  return record.count <= 30;
}
function removeClient(client) {
  const room = rooms.get(client.code);
  if (!room) return;
  if (room[client.role] === client) room[client.role] = null;
  const peer = room[client.role === 'eyes' ? 'controller' : 'eyes'];
  if (peer) sendJson(peer, { type: 'disconnected' });
  if (!room.eyes && !room.controller) rooms.delete(client.code);
}
function withReply(message, command) {
  const reply = typeof message.reply === 'string' ? message.reply.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (reply && reply.length <= 160) command.reply = reply;
  return command;
}
function handleMessage(client, raw) {
  if (raw.length > 512 || Date.now() - client.lastMessage < 80) return;
  client.lastMessage = Date.now();
  let message;
  try { message = JSON.parse(raw.toString('utf8')); } catch { return; }
  if (client.role !== 'controller') return;
  const peer = rooms.get(client.code)?.eyes;
  if (!peer) { sendJson(client, { type: 'disconnected' }); return; }
  if (message.type === 'blink') sendJson(peer, withReply(message, { type: 'blink' }));
  if (message.type === 'mood' && ['neutral', 'curious', 'happy', 'sleepy', 'surprised', 'sad'].includes(message.mood)) sendJson(peer, withReply(message, { type: 'mood', mood: message.mood }));
  if (message.type === 'look' && ['left', 'right', 'up', 'down', 'center'].includes(message.direction)) sendJson(peer, withReply(message, { type: 'look', direction: message.direction }));
  if (message.type === 'say' && typeof message.text === 'string') {
    const text = message.text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (text && text.length <= 160) sendJson(peer, { type: 'say', text });
  }
  if (message.type === 'reaction' && ['double-blink', 'bounce', 'peek'].includes(message.reaction)) sendJson(peer, { type: 'reaction', reaction: message.reaction });
  if (message.type === 'appearance' && typeof message.autoColor === 'boolean' && /^#[0-9a-f]{6}$/i.test(message.color || '') && ['expressive', 'soft', 'minimal'].includes(message.motion)) {
    sendJson(peer, { type: 'appearance', autoColor: message.autoColor, color: message.color.toLowerCase(), motion: message.motion });
  }
}
function onSocketData(client, chunk) {
  client.buffer = Buffer.concat([client.buffer, chunk]);
  while (client.buffer.length >= 2) {
    const first = client.buffer[0], second = client.buffer[1];
    const opcode = first & 0x0f, masked = Boolean(second & 0x80);
    let size = second & 0x7f, offset = 2;
    if (size === 126) { if (client.buffer.length < 4) return; size = client.buffer.readUInt16BE(2); offset = 4; }
    else if (size === 127) { closeSocket(client.socket); removeClient(client); return; }
    if (!masked || size > 512) { closeSocket(client.socket); removeClient(client); return; }
    if (client.buffer.length < offset + 4 + size) return;
    const mask = client.buffer.subarray(offset, offset + 4); offset += 4;
    const payload = Buffer.from(client.buffer.subarray(offset, offset + size));
    for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4];
    client.buffer = client.buffer.subarray(offset + size);
    if (opcode === 8) { closeSocket(client.socket); removeClient(client); return; }
    if (opcode === 9) { sendFrame(client.socket, 10, payload); continue; }
    if (opcode === 1) handleMessage(client, payload);
  }
}
function upgrade(request, socket, head) {
  const ip = request.socket.remoteAddress || 'unknown';
  if (!allowedAttempt(ip)) return rejectUpgrade(socket, 429, 'Too Many Requests');
  if (!safeOrigin(request.headers.origin, request.headers.host || '')) return rejectUpgrade(socket, 403, 'Forbidden');
  if (request.url.split('?')[0] !== '/Megabrain-Ai/sync' || request.headers.upgrade?.toLowerCase() !== 'websocket') return rejectUpgrade(socket, 404, 'Not Found');
  const url = new URL(request.url, 'http://localhost');
  const code = url.searchParams.get('code') || '';
  const role = url.searchParams.get('role') || '';
  if (!/^\d{10}$/.test(code) || !['eyes', 'controller'].includes(role)) return rejectUpgrade(socket, 400, 'Bad Request');
  const key = request.headers['sec-websocket-key'];
  if (!key || request.headers['sec-websocket-version'] !== '13') return rejectUpgrade(socket, 400, 'Bad Request');
  let room = rooms.get(code);
  if (role === 'eyes') {
    if (room?.eyes) return rejectUpgrade(socket, 409, 'Room Already Active');
    if (!room) { room = { eyes: null, controller: null }; rooms.set(code, room); }
  } else if (!room?.eyes || room.controller) return rejectUpgrade(socket, 404, 'Pair Code Unavailable');
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const client = { socket, code, role, buffer: Buffer.alloc(0), lastMessage: 0 };
  room[role] = client;
  socket.on('data', chunk => onSocketData(client, chunk));
  socket.on('close', () => removeClient(client));
  socket.on('error', () => removeClient(client));
  if (head?.length) onSocketData(client, head);
  sendJson(client, { type: room.controller && room.eyes ? 'paired' : role === 'eyes' ? 'waiting' : 'paired' });
  const peer = room[role === 'eyes' ? 'controller' : 'eyes'];
  if (peer) sendJson(peer, { type: 'paired' });
}

const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/_app/health' || pathname === '/Megabrain-Ai/_app/health') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ ok: true })); return;
  }
  let decoded;
  const appPath = pathname === '/Megabrain-Ai' ? '/' : pathname.startsWith('/Megabrain-Ai/') ? pathname.slice('/Megabrain-Ai'.length) : pathname;
  try { decoded = decodeURIComponent(appPath); } catch { response.writeHead(400); response.end('Bad request'); return; }
  if (decoded.includes('\0') || decoded.split('/').some(part => part.startsWith('.'))) { response.writeHead(404); response.end('Not found'); return; }
  const relative = path.normalize(decoded).replace(/^[/\\]+/, '');
  let file = path.resolve(ROOT, relative || 'index.html');
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { response.writeHead(403); response.end('Forbidden'); return; }
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch {}
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); response.end('Not found'); return; }
    const extension = path.extname(file).toLowerCase();
    const headers = { 'Content-Type': MIME[extension] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
    if (['.html', '.webmanifest', '.js'].includes(extension)) headers['Cache-Control'] = 'no-cache';
    else headers['Cache-Control'] = 'public, max-age=3600';
    response.writeHead(200, headers); response.end(data);
  });
});
server.on('upgrade', upgrade);
server.listen(PORT, '0.0.0.0', () => console.log(`PocketPal ready on ${PORT}`));
