const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('./config');
const { User } = require('./models');

let io = null;

const sessionRoom = (sid) => `session:${sid}`;

/**
 * Real-time channel used for the "single login at a time" rule.
 * Every authenticated socket joins a room named after its session id, so when the same
 * user logs in elsewhere we can target exactly the old browser.
 */
const init = (httpServer) => {
  io = new Server(httpServer, { cors: { origin: config.clientOrigin, credentials: true } });

  io.use(async (socket, next) => {
    try {
      const payload = jwt.verify(socket.handshake.auth?.token || '', config.jwt.secret);
      const user = await User.findByPk(payload.sub, { attributes: ['id', 'currentSessionId'] });
      socket.data.sid = payload.sid;
      // Token is stale already (user logged in elsewhere): let the client know immediately.
      socket.data.stale = !user || user.currentSessionId !== payload.sid;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    if (socket.data.stale) {
      socket.emit('force-logout', {
        reason: 'SESSION_INVALIDATED',
        message: 'You have logged in from another browser, so you have been logged out here.',
      });
      socket.disconnect(true);
      return;
    }
    socket.join(sessionRoom(socket.data.sid));
  });

  return io;
};

const notifySessionReplaced = (oldSid) => {
  if (!io || !oldSid) return;
  io.to(sessionRoom(oldSid)).emit('force-logout', {
    reason: 'SESSION_INVALIDATED',
    message: 'You have logged in from another browser, so you have been logged out here.',
  });
};

module.exports = { init, notifySessionReplaced };
