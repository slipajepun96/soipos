import { API, POS_PAGE, pageUrl } from './addresses';
import { t } from '@/lib/i18n';

/** Addresses the POS uses: its own page, the API, and the app's other screens (pages.jsx). */

const API_ROUTES = {
    'pos.sales': '/sales',
    'language.update': '/language',
    'pos.tables.index': '/tables',
    'pos.tables.order': '/tables/:/order',
    'pos.tables.serve': '/table-items/:/serve',
    'pos.tables.remove': '/table-items/:/remove',
    'pos.chip.store': '/chip',
    'pos.chip.show': '/chip/:',
    'pos.chip.cancel': '/chip/:/cancel',
    'pos.preorders.search': '/preorders',
    'pos.preorders.show': '/preorders/:',
    'pos.preorders.collect': '/preorders/:/collect',
    'sales.receipt': '/sales/:/receipt',
    'sales.receipt.a4': '/sales/:/receipt/a4',
    'sales.invoice': '/sales/:/invoice',
    'sales.payments.proof.store': '/sales/:/payments/:/proof',
};

/** Handled by the app itself (inertia.jsx). */
const APP_ROUTES = ['login.store', 'store.select'];

const PAGE_ROUTES = {
    dashboard: '/home',
    'sales.index': '/sales',
    'preorders.index': '/preorders',
    'sales.invoices.index': '/sales/invoices',
    'sales.events.index': '/sales/events',
    'sales.events.show': '/sales/events/:',
    'sales.events.jointPos': '/sales/events/:/joint-pos',
    'inventory.index': '/inventory',
    'store.choose': '/choose-store',
    'profile.edit': '/profile',
    'settings.edit': '/settings',
    'company.show': '/company',
    'setup.show': '/setup',
    about: '/about',
    'admin.dashboard': '/admin',
    'password.request': '/forgot-password',
    privacy: '/privacy',
    logout: '/logout', // inertia.jsx does it
};

/** Stands in for the website's route() helper in the screens both share. */
export function route(name, params) {
    if (name === undefined) return { current: (pattern) => pattern === 'sales.pos' };
    if (name === 'sales.pos') return POS_PAGE;
    if (APP_ROUTES.includes(name)) return name;
    const path = API_ROUTES[name] ?? PAGE_ROUTES[name];
    if (!path) throw new Error(t('The app\'s POS has no address for "{{name}}".', { name }));

    const query = params && typeof params === 'object' && !Array.isArray(params) ? `?${new URLSearchParams(params)}` : '';
    const ids = query ? [] : [params].flat();
    const address = path.replace(/:/g, () => encodeURIComponent(ids.shift())) + query;
    return name in API_ROUTES ? API + address : pageUrl(address);
}
