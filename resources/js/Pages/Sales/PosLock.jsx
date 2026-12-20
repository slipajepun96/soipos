import { useState } from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import { LockKeyhole } from 'lucide-react';
import AccessCodeInput from '@/Components/AccessCodeInput';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { BiometricUnlock, unlock as openPos } from '@/lib/posBackend';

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
            <Head title="Open the POS" />
            <div className="mx-auto w-full max-w-md px-4 pt-10 sm:pt-20">
                <div className="space-y-6 rounded-xl border bg-card p-6 shadow-sm">
                    <div className="space-y-2">
                        <LockKeyhole className="h-8 w-8" />
                        <h1 className="text-xl font-semibold">Scan your code to open the POS</h1>
                        <p className="text-sm text-muted-foreground">Sales are recorded under the name of the person who scans.</p>
                    </div>
                    <AccessCodeInput label="Your code" error={errors.code} busy={busy} onCode={unlock} />
                    <BiometricUnlock />
                    <p className="border-t pt-4 text-sm text-muted-foreground">
                        {company?.is_owner ? (
                            <>No card yet? <Link href={route('company.show', { tab: 'staff' })} className="font-medium text-foreground underline underline-offset-4">See and print your code</Link></>
                        ) : 'No card, or lost it? Ask your company owner to print one.'}
                    </p>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
