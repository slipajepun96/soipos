import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head } from '@inertiajs/react';
import { t } from '@/lib/i18n';

export default function Dashboard() {
    return (
        <AuthenticatedLayout title={t('About')}>
            <Head title={t('About')} />

            <div className="py-12">
                <div className="mx-auto max-w-7xl sm:px-6 lg:px-8">
                    <div className="overflow-hidden bg-white shadow-sm sm:rounded-lg">
                        <div className="p-6 text-gray-900">
                            {t('Owned and developed by Umar Qayyum bin Zainal.')} <br />
                            {t('Licensed to')} <b>{t('PKPP Agro Sdn. Bhd.')}</b> {t('only for usage, not for further development.')}
                        </div>
                    </div>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
