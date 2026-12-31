/**
 * Applies the D1 migrations. `cf` addresses a database by id, so the id is
 * resolved the same way as in `cloudflare.config.ts`.
 *
 * Usage: node scripts/migrate-d1.mjs [--local]
 */
import { spawnSync } from 'node:child_process';
import { resolveDeployConfig } from './deploy-config.mjs';

const flags = process.argv.slice(2);
const { databaseId, migrationsDir } = resolveDeployConfig({ requireDatabaseId: !flags.includes('--local') });
const { status, error } = spawnSync(
    'cf',
    ['d1', 'migrations', 'apply', databaseId, '--dir', migrationsDir, ...flags],
    // The package script puts node_modules/.bin on PATH; Windows needs a shell for .cmd shims.
    { stdio: 'inherit', shell: process.platform === 'win32' },
);
if (error) {
    throw error;
}
process.exit(status ?? 1);
