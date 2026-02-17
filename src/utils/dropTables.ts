import { pool } from '../config/database';

async function dropTables() {
  const client = await pool.connect();
  try {
    await client.query(`
      DROP TABLE IF EXISTS cancellations CASCADE;
      DROP TABLE IF EXISTS pricing_logs CASCADE;
      DROP TABLE IF EXISTS pool_members CASCADE;
      DROP TABLE IF EXISTS pool_groups CASCADE;
      DROP TABLE IF EXISTS ride_requests CASCADE;
      DROP TABLE IF EXISTS cabs CASCADE;
      DROP TABLE IF EXISTS passengers CASCADE;
      DROP TYPE IF EXISTS request_status CASCADE;
      DROP TYPE IF EXISTS cab_status CASCADE;
      DROP TYPE IF EXISTS pool_status CASCADE;
    `);
    console.log('All tables dropped');
  } catch (error) {
    console.error('Drop failed:', error);
  } finally {
    client.release();
    await pool.end();
  }
}

dropTables();