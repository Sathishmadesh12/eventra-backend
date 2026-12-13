const env = require('./config/env');
const app = require('./app');
const { sequelize } = require('./models');
const { verifyConnection } = require('./services/mailer');
const emailQueue = require('./jobs/emailQueue');
const scheduler = require('./jobs/scheduler');

async function bootstrap() {
  try {
    await sequelize.authenticate();
    console.log(`[db] connected to postgres://${env.db.host}:${env.db.port}/${env.db.name}`);
  } catch (err) {
    console.error('[db] connection failed:', err.message);
    console.error('      Check DB_* values in backend/.env and run "npm run setup" once.');
    process.exit(1);
  }

  await verifyConnection();
  emailQueue.start();
  scheduler.start();

  const server = app.listen(env.port, () => {
    console.log(`[api] Eventra API running on http://localhost:${env.port}/api`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[api] ${signal} received, shutting down...`);
    emailQueue.stop();
    server.close(async () => {
      await sequelize.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
