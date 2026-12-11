const { Server } = require('socket.io');
const cookie = require('cookie');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { COOKIE_NAME, verifyToken } = require('../utils/session');
const chat = require('../services/chatService');

let io = null;
const room = (groupId) => `group:${groupId}`;

// At most 10 messages per 10 seconds per connection
function throttle(socket) {
  const now = Date.now();
  const recent = (socket.data.sent || []).filter((time) => now - time < 10000);
  if (recent.length >= 10) {
    throw new AppError(429, 'RATE_LIMITED', 'You are sending messages too fast.');
  }
  recent.push(now);
  socket.data.sent = recent;
}

// Wraps a handler so it always answers through the acknowledgement callback:
// { ok: true, ... } or { ok: false, error: { code, message } }
const handle = (fn) => async (payload, ack) => {
  const done = typeof ack === 'function' ? ack : () => {};
  try {
    done({ ok: true, ...(await fn(payload || {})) });
  } catch (err) {
    const known = err instanceof AppError;
    if (!known) console.error('Socket error:', err);
    done({
      ok: false,
      error: {
        code: known ? err.code : 'INTERNAL_ERROR',
        message: known ? err.message : 'Something went wrong on our side.',
      },
    });
  }
};

function initSockets(server) {
  io = new Server(server, {
    cors: { origin: env.clientOrigins, credentials: true },
  });

  // Same login as the REST API: the httpOnly cookie travels with the handshake
  io.use(async (socket, next) => {
    try {
      const token = cookie.parse(socket.handshake.headers.cookie || '')[COOKIE_NAME];
      if (!token) return next(new Error('UNAUTHORIZED'));

      const user = await User.findById(verifyToken(token).sub);
      if (!user) return next(new Error('UNAUTHORIZED'));

      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;

    socket.on(
      'group:join',
      handle(async ({ groupId }) => {
        const group = await chat.loadChatGroup(groupId, user._id);
        socket.join(room(group.id));
        return {};
      })
    );

    socket.on(
      'group:leave',
      handle(async ({ groupId }) => {
        socket.leave(room(String(groupId)));
        return {};
      })
    );

    socket.on(
      'message:send',
      handle(async ({ groupId, text }) => {
        throttle(socket);
        const message = await chat.sendMessage(groupId, user, text);
        io.to(room(message.groupId)).emit('message:new', { message });
        return { message };
      })
    );
  });

  return io;
}

// Used by the REST route so messages posted over HTTP reach connected members too
function broadcastMessage(message) {
  if (io) io.to(room(message.groupId)).emit('message:new', { message });
}

// When someone leaves a group, stop sending them its messages straight away
async function removeUserFromGroup(groupId, userId) {
  if (!io) return;
  const sockets = await io.in(room(groupId)).fetchSockets();
  sockets
    .filter((s) => String(s.data.user._id) === String(userId))
    .forEach((s) => s.leave(room(groupId)));
}

module.exports = { initSockets, broadcastMessage, removeUserFromGroup };