import { usePage } from '@inertiajs/react';
import LinkTabs from '@/Components/LinkTabs';
import { isNativeApp } from '@/lib/native';
import { isRestaurant } from '@/lib/plans';
import { t } from '@/lib/i18n';

/**
 * The tabs shared by every Settings page. Store details and tables belong to the current store; the other
 * tabs are the company's, for owners only, and also open without a store or with an unpaid bill.
 */
export default function SettingsTabs({ current }) {
    const { store, company } = usePage().props;
    const companyTab = (value, label) => company?.is_owner && { value, label, href: route('company.show', { tab: value }) };
    const tabs = [
        store && { value: 'store', label: t('Store details'), href: route('settings.edit') },
        store && isRestaurant(company) && { value: 'tables', label: t('Tables'), href: route('tables.index') },
        companyTab('stores', t('Stores')),
        companyTab('staff', t('Members')),
        companyTab('tax', t('Tax & charges')),
        !isNativeApp && companyTab('billing', t('Subscription')),
    ].filter(Boolean);

    return tabs.length < 2 ? null : <LinkTabs label={t('Settings')} tabs={tabs} current={current} />;
}
