import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serverUrl } from './native/server-url.js';

const path = (file) => fileURLToPath(new URL(file, import.meta.url));

/**
 * Builds the POS that is inside the phone app (npm run build:app). It shares its screens with the
 * website; only these two modules are swapped for the app's own.
 */
export default defineConfig({
    root: path('native/app'),
    base: '/',
    publicDir: false,
    define: { __SOIPOS_URL__: JSON.stringify(serverUrl) },
    resolve: {
        alias: [
            { find: '@inertiajs/react', replacement: path('resources/js/pos-app/inertia.jsx') },
            { find: '@/lib/posBackend', replacement: path('resources/js/pos-app/backend.jsx') },
            { find: '@', replacement: path('resources/js') },
        ],
    },
    build: {
        outDir: path('native/dist'),
        emptyOutDir: true,
        rollupOptions: { input: [path('native/app/index.html'), path('native/app/unreachable.html')] },
    },
    plugins: [
        react(),
        { name: 'loading-logo', transformIndexHtml: { order: 'pre', handler: (html) => html.replace('<!--loading-->', () => readFileSync(path('resources/loading.html'), 'utf8')) } },
    ],
});
