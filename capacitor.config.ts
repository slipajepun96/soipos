import type { CapacitorConfig } from '@capacitor/cli';
import { readFileSync } from 'node:fs';

// All screens are inside the app (native/dist); only their data comes from the server.
// The server's address is in native/server.json; for a test build on another server:
// SOIPOS_URL=http://10.0.2.2:8000 npm run build:app
const url = process.env.SOIPOS_URL || JSON.parse(readFileSync('native/server.json', 'utf8')).url;
const testing = Boolean(process.env.SOIPOS_URL);
const { protocol } = new URL(url);

const config: CapacitorConfig = {
    appId: 'dev.slipa.soipos', // cannot change after the first store release
    appName: 'SoiPOS',
    webDir: 'native/dist',
    backgroundColor: '#ffffff', // also shows behind the status bar, whose icons are dark
    appendUserAgent: 'SoiPOSApp/2', // looked for by App\Support\NativeApp; the website uses /2 to know version 1.0 has its own POS (lib/appPos.js)
    server: {
        cleartext: protocol === 'http:',
    },
    android: { webContentsDebuggingEnabled: testing, allowMixedContent: protocol === 'http:' }, // test builds only
    plugins: {
        SplashScreen: { launchShowDuration: 1200, backgroundColor: '#096f86' },
        SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'LIGHT' },
    },
};

export default config;
