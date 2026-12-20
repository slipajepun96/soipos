import { menuController } from '@ionic/core/components';
import { Boxes, CalendarDays, ClipboardList, FileText, House, Receipt, ShoppingCart, UtensilsCrossed } from 'lucide-react';
import { isBusiness, isRestaurant } from '@/lib/plans';
import { isCashier } from '@/lib/roles';

const STORE_NAV = [
    { label: 'Home', route: 'dashboard', match: ['dashboard'], icon: House },
    { label: 'POS', route: 'sales.pos', match: ['sales.pos', 'sales.events.jointPos', 'pos.lock'], icon: ShoppingCart },
    { label: 'Tables', route: 'tables.index', match: ['tables.*'], icon: UtensilsCrossed }, // restaurants only
    { label: 'Sales', route: 'sales.index', match: ['sales.index', 'sales.tax'], icon: Receipt },
    { label: 'Pre-orders', route: 'preorders.index', match: ['preorders.*'], icon: ClipboardList },
    { label: 'Quotes & Invoices', route: 'sales.invoices.index', match: ['sales.invoices.*', 'sales.quotations.*'], icon: FileText },
    { label: 'Events', route: 'sales.events.index', match: ['sales.events.index', 'sales.events.show'], icon: CalendarDays },
    { label: 'Inventory', route: 'inventory.index', match: ['inventory.*', 'product.*', 'productCategories.*', 'supplier.*'], icon: Boxes },
];

export const ADMIN_NAV = [
    { label: 'Companies', route: 'admin.dashboard', match: ['admin.dashboard', 'admin.companies.*'] },
    { label: 'Users', route: 'admin.users.index', match: ['admin.users.*'] },
    { label: 'Pricing', route: 'admin.pricing.edit', match: ['admin.pricing.*'] },
];

export const isActive = (item) => item.match.some((pattern) => route().current(pattern));

const ESSENTIAL_ROUTES = ['dashboard', 'sales.pos', 'tables.index', 'inventory.index'];

/** Cashiers only use the POS; the Essential plan has fewer sections. Takes the shared page props. */
export function storeNav({ auth: { user }, company }) {
    if (isCashier(user)) return STORE_NAV.filter((item) => item.route === 'sales.pos');

    return STORE_NAV.filter((item) => (isBusiness(company) || ESSENTIAL_ROUTES.includes(item.route))
        && (item.route !== 'tables.index' || isRestaurant(company)));
}

/** Account links, in the user menu (desktop) and the slide-out menu. Takes the shared page props. */
export function storeLinks({ auth: { user }, store, company }) {
    const posOnly = isCashier(user);

    return [
        (company?.store_count ?? 0) > 1 && { label: 'Switch store', href: route('store.choose') },
        !posOnly && { label: 'Profile', href: route('profile.edit') },
        // Owners reach their stores, members and subscription even before choosing a store.
        !posOnly && (store || company?.is_owner) && { label: 'Settings', href: route(store ? 'settings.edit' : 'company.show') },
        !posOnly && store && { label: 'Setup guide', href: route('setup.show') },
        !posOnly && store && { label: 'About', href: route('about') },
        user.is_master_admin && { label: 'Master admin', href: route('admin.dashboard') },
    ].filter(Boolean);
}

/** The slide-out menu on phones and tablets (AppFrame). */
export const MENU_ID = 'app-menu';
export const openMenu = () => menuController.open(MENU_ID);
export const closeMenu = () => { menuController.close(MENU_ID); };

/** Pages scroll inside the app frame, not the window. */
export const scrollPageToTop = () => document.querySelector('.ion-content-scroll-host')?.scrollTo({ top: 0 });
