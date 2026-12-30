const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwt: {
    secret: process.env.JWT_SECRET || 'change-me-in-production',
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  },
  db: {
    dialect: process.env.DB_DIALECT || 'sqlite', // sqlite | mysql | postgres
    storage: path.resolve(__dirname, '..', '..', process.env.DB_STORAGE || 'database.sqlite'),
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    name: process.env.DB_NAME || 'event_portal',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  },
  upload: {
    dir: path.resolve(__dirname, '..', '..', process.env.UPLOAD_DIR || 'uploads'),
    maxFiles: 5,
    maxFileSizeBytes: 5 * 1024 * 1024,
  },
  loginRateLimit: {
    windowMs: Number(process.env.LOGIN_WINDOW_MS) || 15 * 60 * 1000,
    max: Number(process.env.LOGIN_MAX_ATTEMPTS) || 10,
  },
  defaultTimezone: 'UTC',
};

module.exports = config;
