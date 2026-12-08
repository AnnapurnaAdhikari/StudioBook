import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Generates a Postgres variant of the Prisma schema from the single canonical
// SQLite schema. Only the datasource provider line changes, so model
// definitions cannot drift between local development and deployment.
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(scriptDir, '..');
const sourcePath = path.join(serverRoot, 'prisma', 'schema.prisma');
const targetPath = path.join(serverRoot, 'prisma', 'schema.postgres.prisma');

const source = readFileSync(sourcePath, 'utf8');
const target = source.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');

if (target === source) {
  console.error('Could not find the sqlite provider line in prisma/schema.prisma');
  process.exit(1);
}

writeFileSync(targetPath, target);
console.log(`Wrote ${path.relative(serverRoot, targetPath)}`);

if (process.argv.includes('--push')) {
  execFileSync(
    'npx',
    ['prisma', 'db', 'push', '--schema', 'prisma/schema.postgres.prisma', '--skip-generate'],
    { cwd: serverRoot, stdio: 'inherit', shell: true },
  );
}
