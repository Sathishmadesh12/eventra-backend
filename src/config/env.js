const os = require('os');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const bool = (v, fallback = false) => (v === undefined || v === '' ? fallback : String(v).toLowerCase() === 'true');
const int = (v, fallback) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : fallback);

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: int(process.env.PORT, 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  apiUrl: process.env.API_URL || `http://localhost:${int(process.env.PORT, 5000)}`,

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: int(process.env.DB_PORT, 5432),
    name: process.env.DB_NAME || 'eventra',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    ssl: bool(process.env.DB_SSL),
    logging: bool(process.env.DB_LOGGING),
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  smtp: {
    host: process.env.SMTP_HOST || '',
    port: int(process.env.SMTP_PORT, 587),
    secure: bool(process.env.SMTP_SECURE),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'Eventra <no-reply@eventra.edu>',
  },

  emailQueue: {
    intervalMs: int(process.env.EMAIL_WORKER_INTERVAL_MS, 15000),
    batchSize: int(process.env.EMAIL_BATCH_SIZE, 20),
    maxAttempts: int(process.env.EMAIL_MAX_ATTEMPTS, 3),
  },

  cronSecret: process.env.CRON_SECRET || '',

  // Vercel functions have a read-only filesystem except the temp folder.
  uploadDir: process.env.VERCEL ? path.join(os.tmpdir(), 'eventra-uploads') : path.resolve(__dirname, '../../uploads'),
};

env.isVercel = Boolean(process.env.VERCEL);

env.isProd = env.nodeEnv === 'production';

module.exports = env;
