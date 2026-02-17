import { readFileSync } from 'fs';
import { join } from 'path';
import { pool } from '../config/database';

async function migrate() {
  const client = await pool.connect();
  try {
    const sql = readFileSync(join(__dirname, '../../migrations/1_create_tables.sql'), 'utf-8');
    await client.query(sql);
    console.log('Migration completed successfully');
  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();