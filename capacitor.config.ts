import type { CapacitorConfig } from '@capacitor/cli';
import { readFileSync } from 'node:fs';

// The app starts on its own pages (the POS, native/dist) and opens the website for everything else.
// The website's address is in native/server.json; for a test build on another server:
// SOIPOS_URL=http://10.0.2.2:8000 npm run build:app
const url = process.env.SOIPOS_URL || JSON.parse(readFileSync('native/server.json', 'utf8')).url;
const testing = Boolean(process.env.SOIPOS_URL);
const { hostname, origin, protocol } = new URL(url);

const config: CapacitorConfig = {
    appId: 'dev.slipa.soipos', // cannot change after the first store release
    appName: 'SoiPOS',
    webDir: 'native/dist',
    backgroundColor: '#ffffff', // also shows behind the status bar, whose icons are dark
    appendUserAgent: 'SoiPOSApp/2', // looked for by App\Support\NativeApp; /2 = has its own POS (lib/appPos.js)
    server: {
        allowNavigation: protocol === 'https:' ? [hostname] : [hostname, origin], // stays in the app, with its plugins
        cleartext: protocol === 'http:',
        errorPath: 'unreachable.html',
    },
    android: { webContentsDebuggingEnabled: testing, allowMixedContent: protocol === 'http:' }, // test builds only
    plugins: {
        SplashScreen: { launchShowDuration: 1200, backgroundColor: '#096f86' },
        SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'LIGHT' },
    },
};

export default config;
