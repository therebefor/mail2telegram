import { bindings, defineConfig, triggers } from 'cf/config';
import { resolveDeployConfig } from './scripts/deploy-config.mjs';

// Settings come from the tracked wrangler.jsonc, which `cf` itself ignores, plus
// DEPLOY_* variables: see scripts/deploy-config.mjs. Build settings are in
// vite.config.ts. Anything else (routes, observability, ...) goes here.
const { wrangler, accountId, workerName, databaseId, databaseName, bucketName } = resolveDeployConfig();

const vars = Object.fromEntries(
    Object.entries<any>(wrangler.vars ?? {}).map(([key, value]) => [
        key,
        typeof value === 'string' ? bindings.text(value) : bindings.json(value),
    ]),
);

export default defineConfig({
    accountId,
    worker: {
        name: workerName,
        entrypoint: wrangler.main,
        compatibilityDate: wrangler.compatibility_date,
        triggers: wrangler.triggers.crons.map((schedule: string) => triggers.scheduled({ schedule })),
        assets: {
            notFoundHandling: wrangler.assets.not_found_handling,
            runWorkerFirst: wrangler.assets.run_worker_first,
        },
        // Runtime credentials are deliberately not declared with `bindings.secret()`:
        // that makes them required, which fails the first deploy (they are added in
        // the dashboard afterwards). vite.config.ts declares them for development only.
        // Secrets set in the dashboard survive deploys; plain-text variables do not.
        env: {
            ...vars,
            DB: bindings.d1({ name: databaseName, id: databaseId }),
            BUCKET: bucketName ? bindings.r2({ name: bucketName }) : undefined,
            AI: wrangler.ai && bindings.ai(),
        },
    },
});
