import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serverUrl } from './native/server-url.js';

const path = (file) => fileURLToPath(new URL(file, import.meta.url));

/**
 * Builds the screens inside the phone app (npm run build:app), which are the website's. In two parts:
 *   index.html               logging in and the POS, with these two modules swapped for the app's own
 *   pages.html (mode pages)  every other screen, with the real Inertia
 */
export default defineConfig(({ mode }) => {
    const pages = mode === 'pages';
    // The website's addresses (route()), as they are in this version of the code.
    if (pages) execFileSync('php', ['artisan', 'ziggy:generate', 'native/routes.js', `--url=${serverUrl.replace(/\/$/, '')}`], { cwd: path('.'), stdio: 'inherit' });

    return {
        root: path('native/app'),
        base: '/',
        publicDir: false,
        define: { __SOIPOS_URL__: JSON.stringify(serverUrl) },
        resolve: {
            alias: [
                ...(pages ? [{ find: 'ziggy-js', replacement: path('vendor/tightenco/ziggy/dist/index.esm.js') }] : [
                    { find: '@inertiajs/react', replacement: path('resources/js/pos-app/inertia.jsx') },
                    { find: '@/lib/posBackend', replacement: path('resources/js/pos-app/backend.jsx') },
                ]),
                { find: '@', replacement: path('resources/js') },
            ],
        },
        build: {
            outDir: path('native/dist'),
            emptyOutDir: !pages, // the pages are built second
            rollupOptions: { input: path(pages ? 'native/app/pages.html' : 'native/app/index.html') },
        },
        plugins: [
            react(),
            { name: 'loading-logo', transformIndexHtml: { order: 'pre', handler: (html) => html.replace('<!--loading-->', () => readFileSync(path('resources/loading.html'), 'utf8')) } },
        ],
    };
});
