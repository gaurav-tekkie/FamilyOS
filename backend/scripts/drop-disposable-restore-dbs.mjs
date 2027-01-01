import pg from 'pg';

const sourceUrl = process.env.DATABASE_URL;
if (!sourceUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const adminUrl = new URL(sourceUrl);
adminUrl.pathname = '/postgres';
const client = new pg.Client({ connectionString: adminUrl.toString() });
await client.connect();
for (const name of ['familyos_restore_src', 'familyos_restore_dst', 'familyos_migrate_check']) {
  await client.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()', [name]);
  await client.query(`DROP DATABASE IF EXISTS ${name}`);
}
await client.end();
console.log('Dropped disposable validation databases');
