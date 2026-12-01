import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { readSession, COOKIE } from '../middleware/auth.js';
let io;
export function initRealtime(server) {
  io = new Server(server, { cors: { origin: env.clientUrl, credentials: true } });
  io.on('connection', async (socket) => {
    const cookies = Object.fromEntries((socket.handshake.headers.cookie || '').split(';').map((c) => { const i = c.indexOf('='); return [c.slice(0, i).trim(), decodeURIComponent(c.slice(i + 1))]; }));
    const [user, admin] = await Promise.all([readSession(cookies[COOKIE.user], 'user'), readSession(cookies[COOKIE.admin], 'admin')]);
    if (user) socket.join(`user:${user._id}`);
    if (admin) socket.join('admins');
  });
  return io;
}
export const toAdmins = (event, data) => io?.to('admins').emit(event, data);
export const toUser = (userId, event, data) => io?.to(`user:${userId}`).emit(event, data);
export const toAll = (event, data) => io?.emit(event, data);
