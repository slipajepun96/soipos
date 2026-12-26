import { useState } from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import { LockKeyhole } from 'lucide-react';
import AccessCodeInput from '@/Components/AccessCodeInput';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { BiometricUnlock, unlock as openPos } from '@/lib/posBackend';
import { Trans, t } from '@/lib/i18n';

/** In front of the POS: whoever is going to sell scans their code. */
export default function PosLock() {
    const { company, errors } = usePage().props;
    const [busy, setBusy] = useState(false);

    const unlock = (code) => {
        setBusy(true);
        openPos(code, { onFinish: () => setBusy(false) });
    };

    return (
        <AuthenticatedLayout>
            <Head title={t('Open the POS')} />
            <div className="mx-auto w-full max-w-md px-4 pt-10 sm:pt-20">
                <div className="space-y-6 rounded-xl border bg-card p-6 shadow-sm">
                    <div className="space-y-2">
                        <LockKeyhole className="h-8 w-8" />
                        <h1 className="text-xl font-semibold">{t('Scan your code to open the POS')}</h1>
                        <p className="text-sm text-muted-foreground">{t('Sales are recorded under the name of the person who scans.')}</p>
                    </div>
                    <AccessCodeInput label={t('Your code')} error={errors.code} busy={busy} onCode={unlock} />
                    <BiometricUnlock />
                    <p className="border-t pt-4 text-sm text-muted-foreground">
                        {company?.is_owner ? (
                            <Trans i18nKey="No card yet? <a>See and print your code</a>" components={{ a: <Link href={route('company.show', { tab: 'staff' })} className="font-medium text-foreground underline underline-offset-4" /> }} />
                        ) : t('No card, or lost it? Ask your company owner to print one.')}
                    </p>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
