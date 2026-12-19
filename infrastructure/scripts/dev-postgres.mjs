import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const databaseDir = path.resolve(process.cwd(), '.pgdata');
const isInitialized = fs.existsSync(path.join(databaseDir, 'PG_VERSION'));

const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'gso_user',
  password: 'gso_password',
  port: 5432,
  persistent: true,
  onLog: (msg) => {
    if (String(msg).trim()) process.stdout.write(`[postgres] ${msg}\n`);
  },
});

async function main() {
  if (!isInitialized) {
    console.log('Initializing local PostgreSQL cluster in .pgdata...');
    await pg.initialise();
  }

  console.log('Starting local PostgreSQL on port 5432...');
  await pg.start();

  try {
    await pg.createDatabase('giftsolutiononline');
    console.log('Created database: giftsolutiononline');
  } catch {
    console.log('Database giftsolutiononline already exists.');
  }

  console.log('Local PostgreSQL is ready: postgresql://gso_user:gso_password@localhost:5432/giftsolutiononline');

  const shutdown = async () => {
    console.log('Stopping local PostgreSQL...');
    await pg.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  // Keep daemon alive
  setInterval(() => {}, 60_000);
}

main().catch((err) => {
  console.error('Failed to start local PostgreSQL:', err);
  process.exit(1);
});
