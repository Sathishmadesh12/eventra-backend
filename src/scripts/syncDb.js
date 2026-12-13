/*
 * Creates / updates all tables from the Sequelize models.
 *   npm run db:sync   -> safe "alter" sync (keeps data)
 *   npm run db:reset  -> drops and recreates every table (DELETES DATA)
 */
const { sequelize } = require('../models');

(async () => {
  const force = process.argv.includes('--force');
  try {
    await sequelize.authenticate();
    await sequelize.sync(force ? { force: true } : { alter: true });
    console.log(`[db] schema ${force ? 'recreated' : 'synchronised'} successfully`);
  } catch (err) {
    console.error('[db] sync failed:', err.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
})();
