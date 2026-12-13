const pg = require('pg');
const { Sequelize } = require('sequelize');
const env = require('./env');

const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: 'postgres',
  dialectModule: pg, // explicit so serverless bundlers include the driver
  logging: env.db.logging ? (sql) => console.log(`[sql] ${sql}`) : false,
  dialectOptions: env.db.ssl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
  pool: env.isVercel ? { max: 2, min: 0, idle: 5000, acquire: 20000 } : { max: 10, min: 0, idle: 10000, acquire: 30000 },
  define: {
    underscored: true,
    timestamps: true,
  },
});

module.exports = sequelize;
