/**
 * `npm run lang`: which English texts of the screens (t('…'), <Trans i18nKey>) and of the server (__('…')) have
 * no Malay yet, and which translations are not used any more. `npm run lang -- --write` adds the missing ones,
 * empty, to resources/js/locales/ms.json and lang/ms.json. Empty means: shown in English.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const files = (dir, ending) => readdirSync(join(root, dir), { recursive: true }).filter((f) => f.endsWith(ending[0]) || f.endsWith(ending[1] ?? ending[0])).map((f) => join(root, dir, f));
const json = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));
const write = process.argv.includes('--write');

/* ---------- screens ---------- */
const screen = new Map(); // key -> has a plural
const texts = (node) => {
    if (node?.type === 'StringLiteral') return [node.value];
    if (node?.type === 'ConditionalExpression') return [...texts(node.consequent), ...texts(node.alternate)];
    if (node?.type === 'LogicalExpression') return [...texts(node.left), ...texts(node.right)];
    return [];
};
for (const file of files('resources/js', ['.jsx', '.js'])) {
    traverse(parse(readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] }), {
        CallExpression({ node }) {
            if (node.callee.name !== 't') return;
            const plural = node.arguments[1]?.properties?.some((p) => p.key?.name === 'count') ?? false;
            const context = node.arguments[1]?.properties?.find((p) => p.key?.name === 'context')?.value.value; // one English word, two Malay ones
            texts(node.arguments[0]).forEach((key) => { const k = context ? `${key}_${context}` : key; screen.set(k, plural || screen.get(k) || false); });
        },
        JSXAttribute({ node }) {
            if (node.name.name === 'i18nKey') texts(node.value.type === 'JSXExpressionContainer' ? node.value.expression : node.value).forEach((key) => screen.set(key, false));
        },
    });
}
// Values that come from the server or a list, and are translated where they are shown: t(sale.payment_method).
const values = json('resources/js/locales/values.json');
values.screens.forEach((key) => screen.set(key, screen.get(key) ?? false));

/* ---------- server ---------- */
const server = new Set(values.server);
for (const file of [...files('app', ['.php']), ...files('resources/views', ['.php']), ...files('routes', ['.php'])]) {
    const code = readFileSync(file, 'utf8');
    for (const [, , quote, text] of code.matchAll(/(?<![\w>$])(__|trans_choice)\(\s*(['"])((?:\\.|(?!\2)[^\\])*)\2/g)) {
        server.add(text.replace(quote === "'" ? /\\(['\\])/g : /\\(["\\$])/g, '$1'));
    }
}

let missing = 0;
function check(name, file, keys) {
    const saved = json(file);
    const absent = keys.filter((key) => !saved[key]);
    const unused = Object.keys(saved).filter((key) => !keys.includes(key));
    missing += absent.length;
    console.log(`${name}: ${keys.length} texts, ${absent.length} without Malay, ${unused.length} not used any more`);
    absent.forEach((key) => console.log(`  + ${key}`));
    unused.forEach((key) => console.log(`  - ${key}`));
    if (write && absent.length) writeFileSync(join(root, file), `${JSON.stringify({ ...saved, ...Object.fromEntries(absent.map((key) => [key, ''])) }, null, 4)}\n`);
}
check('Screens', 'resources/js/locales/ms.json', [...screen].map(([key, plural]) => (plural ? `${key}_other` : key)));
check('Server', 'lang/ms.json', [...server].filter((key) => !/^(validation|auth|passwords|pagination)\./.test(key)));

const forms = json('resources/js/locales/en.json');
const plurals = [...screen].filter(([key, plural]) => plural && !(`${key}_one` in forms && `${key}_other` in forms));
plurals.forEach(([key]) => console.log(`  en.json needs ${key}_one and ${key}_other`));
process.exitCode = missing || plurals.length ? 1 : 0;
