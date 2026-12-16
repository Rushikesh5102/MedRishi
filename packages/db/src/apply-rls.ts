import { config as loadDotenv } from 'dotenv';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
loadDotenv({ path: resolve(__dirname, '../../../.env') });

async function main() {
  const ownerUrl = process.env.DATABASE_OWNER_URL;
  if (!ownerUrl) {
    throw new Error('DATABASE_OWNER_URL is required to apply RLS and security policies');
  }

  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const sqlPath = resolve(__dirname, '../prisma/rls_and_security.sql');
    const sql = readFileSync(sqlPath, 'utf8');
    await client.query(sql);
    console.log('Successfully applied PostgreSQL RLS policies, immutability triggers, and security functions.');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Failed to apply RLS:', err);
  process.exit(1);
});
