import { usePage } from '@inertiajs/react';
import LinkTabs from '@/Components/LinkTabs';
import { isNativeApp } from '@/lib/native';
import { isRestaurant } from '@/lib/plans';

/**
 * The tabs shared by every Settings page. Store details and tables belong to the current store; the other
 * tabs are the company's, for owners only, and also open without a store or with an unpaid bill.
 */
export default function SettingsTabs({ current }) {
    const { store, company } = usePage().props;
    const companyTab = (value, label) => company?.is_owner && { value, label, href: route('company.show', { tab: value }) };
    const tabs = [
        store && { value: 'store', label: 'Store details', href: route('settings.edit') },
        store && isRestaurant(company) && { value: 'tables', label: 'Tables', href: route('tables.index') },
        companyTab('stores', 'Stores'),
        companyTab('staff', 'Members'),
        companyTab('tax', 'Tax & charges'),
        !isNativeApp && companyTab('billing', 'Subscription'),
    ].filter(Boolean);

    return tabs.length < 2 ? null : <LinkTabs label="Settings" tabs={tabs} current={current} />;
}
