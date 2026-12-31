import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The Mini App's share of the build. The root `vite.config.ts` adds the Worker to
 * it; the screenshot generator serves it on its own, with a mocked API.
 */
export default defineConfig({
    root: fileURLToPath(new URL('../..', import.meta.url)),
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
            // React belongs to this package, but Vite pre-bundles it from the root.
            react: fileURLToPath(new URL('./node_modules/react', import.meta.url)),
            'react-dom': fileURLToPath(new URL('./node_modules/react-dom', import.meta.url)),
        },
    },
    build: {
        target: 'esnext',
    },
});
