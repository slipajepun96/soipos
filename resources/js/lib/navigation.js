import { menuController } from '@ionic/core/components';
import { Boxes, CalendarDays, ClipboardList, FileText, House, Receipt, ShoppingCart } from 'lucide-react';
import { isBusiness } from '@/lib/plans';
import { isCashier } from '@/lib/roles';
import { t } from '@/lib/i18n';

const STORE_NAV = [
    { label: t('Home'), route: 'dashboard', match: ['dashboard'], icon: House },
    { label: t('POS'), route: 'sales.pos', match: ['sales.pos', 'sales.events.jointPos', 'pos.lock'], icon: ShoppingCart },
    { label: t('Sales'), route: 'sales.index', match: ['sales.index', 'sales.tax'], icon: Receipt },
    { label: t('Pre-orders'), route: 'preorders.index', match: ['preorders.*'], icon: ClipboardList },
    { label: t('Quotes & Invoices'), route: 'sales.invoices.index', match: ['sales.invoices.*', 'sales.quotations.*'], icon: FileText },
    { label: t('Events'), route: 'sales.events.index', match: ['sales.events.index', 'sales.events.show'], icon: CalendarDays },
    { label: t('Inventory'), route: 'inventory.index', match: ['inventory.*', 'product.*', 'productCategories.*', 'supplier.*'], icon: Boxes },
];

export const ADMIN_NAV = [
    { label: t('Companies'), route: 'admin.dashboard', match: ['admin.dashboard', 'admin.companies.*'] },
    { label: t('Users'), route: 'admin.users.index', match: ['admin.users.*'] },
    { label: t('Pricing'), route: 'admin.pricing.edit', match: ['admin.pricing.*'] },
];

export const isActive = (item) => item.match.some((pattern) => route().current(pattern));

const ESSENTIAL_ROUTES = ['dashboard', 'sales.pos', 'inventory.index'];

/** Cashiers only use the POS; the Essential plan has fewer sections. Takes the shared page props. */
export function storeNav({ auth: { user }, company }) {
    if (isCashier(user)) return STORE_NAV.filter((item) => item.route === 'sales.pos');

    return isBusiness(company) ? STORE_NAV : STORE_NAV.filter((item) => ESSENTIAL_ROUTES.includes(item.route));
}

/** Account links, in the user menu (desktop) and the slide-out menu. Takes the shared page props. */
export function storeLinks({ auth: { user }, store, company }) {
    const posOnly = isCashier(user);

    return [
        (company?.store_count ?? 0) > 1 && { label: t('Switch store'), href: route('store.choose') },
        !posOnly && { label: t('Profile'), href: route('profile.edit') },
        // Owners reach their stores, members and subscription even before choosing a store.
        !posOnly && (store || company?.is_owner) && { label: t('Settings'), href: route(store ? 'settings.edit' : 'company.show') },
        !posOnly && store && { label: t('Setup guide'), href: route('setup.show') },
        !posOnly && store && { label: t('About'), href: route('about') },
        user.is_master_admin && { label: t('Master admin'), href: route('admin.dashboard') },
    ].filter(Boolean);
}

/** The slide-out menu on phones and tablets (AppFrame). */
export const MENU_ID = 'app-menu';
export const openMenu = () => menuController.open(MENU_ID);
export const closeMenu = () => { menuController.close(MENU_ID); };

/** Pages scroll inside the app frame, not the window. */
export const scrollPageToTop = () => document.querySelector('.ion-content-scroll-host')?.scrollTo({ top: 0 });
