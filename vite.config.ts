import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { cloudflare } from '@cloudflare/vite-plugin';
import { bindings } from 'cf/config';
import { defineConfig, mergeConfig } from 'vite';
import webConfig from './packages/web/vite.config.ts';

/**
 * Declares every key of `.dev.vars` as a secret, because the plugin only passes
 * declared bindings to the Worker. Development only: a declared secret is required,
 * so declaring them for deploys would fail the first one (see cloudflare.config.ts).
 */
function devSecrets() {
    const path = fileURLToPath(new URL('.dev.vars', import.meta.url));
    const keys = existsSync(path) ? Object.keys(parseEnv(readFileSync(path, 'utf8'))) : [];
    return Object.fromEntries(keys.map(key => [key, bindings.secret()]));
}

// The one build behind `cf dev`, `cf build` and `cf deploy`: the Mini App plus the
// Worker described by cloudflare.config.ts. The plugin only looks for that file in
// the Vite root, which is why the root (and index.html) is the repository root.
export default defineConfig(({ command }) =>
    mergeConfig(webConfig, {
        plugins: [
            cloudflare({
                // The server is typed with @cloudflare/workers-types and its own Environment.
                types: { generate: false },
                config: ({ worker, ...config }) => ({
                    ...config,
                    worker: command === 'serve' ? { ...worker, env: { ...worker.env, ...devSecrets() } } : worker,
                }),
            }),
        ],
        // Localhost only: the plugin also serves unauthenticated local D1 / R2 tools.
        server: { port: 5173 },
    }),
);
