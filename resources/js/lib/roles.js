import { t } from '@/lib/i18n';

export const ROLES = [
    { value: 'cashier', label: t('Cashier'), hint: t('POS only') },
    { value: 'manager', label: t('Store manager'), hint: t('Every page of their stores, and approves voids') },
    { value: 'owner', label: t('Admin / Owner'), hint: t('All stores, members and billing') },
];

export const roleLabel = (role) => ROLES.find((r) => r.value === role)?.label ?? role;

/** A member's personal code (as made by User::newAccessCode), not a product barcode. */
export const isAccessCode = (text) => /^SP[A-HJ-NP-Z2-9]{14}$/i.test(String(text).trim());

/** Cashiers only see the POS. */
export const isCashier = (user) => Boolean(user?.company_id) && user.role === 'cashier' && !user.is_master_admin;
