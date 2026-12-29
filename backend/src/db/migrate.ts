import fs from 'node:fs';
import path from 'node:path';
import { closePool, getPool } from './pool';

async function migrate(): Promise<void> {
  const migrationPath = path.resolve(
    __dirname,
    '../../../supabase/migrations/20261229000100_init_carebridge.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  await getPool().query(sql);
  console.log('Migration applied successfully.');
}

migrate()
  .catch((err) => {
    console.error('Migration failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
