/* Creates the database named in DB_NAME if it does not exist yet. */
const { Client } = require('pg');
const env = require('../config/env');

(async () => {
  const client = new Client({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: 'postgres',
    ssl: env.db.ssl ? { rejectUnauthorized: false } : undefined,
  });
  try {
    await client.connect();
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [env.db.name]);
    if (rowCount) {
      console.log(`[db] database "${env.db.name}" already exists`);
    } else {
      await client.query(`CREATE DATABASE "${env.db.name.replace(/"/g, '')}"`);
      console.log(`[db] database "${env.db.name}" created`);
    }
  } catch (err) {
    console.error('[db] could not create database:', err.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})();
