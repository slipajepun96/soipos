import { readFileSync } from 'node:fs';

/** Address of the website: native/server.json, or SOIPOS_URL for a test build. */
export const serverUrl = process.env.SOIPOS_URL || JSON.parse(readFileSync(new URL('./server.json', import.meta.url), 'utf8')).url;
