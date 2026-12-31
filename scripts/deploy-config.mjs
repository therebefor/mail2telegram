/**
 * Resolves the deployment config shared by `cloudflare.config.ts` and
 * `scripts/migrate-d1.mjs`.
 *
 * The tracked `wrangler.jsonc` holds the structure and provisionable
 * placeholders: the Deploy to Cloudflare button creates D1 / R2 from it and
 * writes the real ids back into its own clone. Every other deployment passes its
 * ids through DEPLOY_* variables -- build variables on Workers Builds, or a
 * gitignored `.env` in the repo root for the CLI -- so a fork never has to edit a
 * tracked file and can always sync with upstream. Process variables win over
 * `.env`, which wins over `wrangler.jsonc`.
 *
 *   DEPLOY_D1_DATABASE_ID     required to deploy
 *   DEPLOY_D1_DATABASE_NAME   defaults to the name in wrangler.jsonc
 *   DEPLOY_R2_BUCKET_NAME     defaults to the bucket in wrangler.jsonc
 *   DEPLOY_WORKER_NAME        defaults to the name in wrangler.jsonc
 *   CLOUDFLARE_ACCOUNT_ID     only needed with access to several accounts
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { parse } from 'jsonc-parser';

/** Local development simulates the database, but `cf` only accepts a UUID as its id. */
const LOCAL_DATABASE_ID = '00000000-0000-4000-8000-000000000000';

const root = fileURLToPath(new URL('..', import.meta.url));

function loadEnv() {
    const path = `${root}.env`;
    const fileEnv = existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
    return { ...fileEnv, ...process.env };
}

function loadWranglerConfig() {
    /** @type {import('jsonc-parser').ParseError[]} */
    const errors = [];
    const config = parse(readFileSync(`${root}wrangler.jsonc`, 'utf8'), errors, { allowTrailingComma: true });
    if (errors.length > 0 || !config || typeof config !== 'object') {
        throw new Error('Failed to read wrangler.jsonc: invalid JSONC');
    }
    return config;
}

/**
 * `local` (and an empty value) marks a provisionable placeholder binding.
 * @param {string | undefined} value
 */
function realId(value) {
    return value && value !== 'local' ? value : undefined;
}

/** Names the fix, and which DEPLOY_* variables did arrive: this is read from a CI log. */
function missingDatabaseId(env) {
    const seen = Object.keys(env)
        .filter(key => key.startsWith('DEPLOY_'))
        .toSorted();
    return new Error(
        'DEPLOY_D1_DATABASE_ID is required.\n' +
            '  Command line: add it to `.env` in the repository root.\n' +
            '  Cloudflare Workers Builds: add it under Settings -> Build -> Build variables and secrets.\n' +
            `  DEPLOY_* variables currently set: ${seen.join(', ') || 'none'}`,
    );
}

/** @param {{ requireDatabaseId?: boolean }} [options] */
export function resolveDeployConfig({ requireDatabaseId = false } = {}) {
    const env = loadEnv();
    const wrangler = loadWranglerConfig();
    const database = wrangler.d1_databases?.find(item => item.binding === 'DB');
    const bucket = wrangler.r2_buckets?.find(item => item.binding === 'BUCKET');

    const databaseId = realId(env.DEPLOY_D1_DATABASE_ID) ?? realId(database?.database_id);
    if (!databaseId && (requireDatabaseId || env.CI)) {
        throw missingDatabaseId(env);
    }

    return {
        wrangler,
        accountId: env.CLOUDFLARE_ACCOUNT_ID || wrangler.account_id,
        workerName: env.DEPLOY_WORKER_NAME || wrangler.name,
        databaseId: databaseId ?? LOCAL_DATABASE_ID,
        databaseName: env.DEPLOY_D1_DATABASE_NAME || database?.database_name || 'mail2telegram',
        bucketName: realId(env.DEPLOY_R2_BUCKET_NAME || bucket?.bucket_name),
        migrationsDir: `${root}${database?.migrations_dir ?? 'packages/server/migrations'}`,
    };
}
