import { Head, Link } from '@inertiajs/react';
import { Lock, LogOut } from 'lucide-react';
import GuestLayout from '@/Layouts/GuestLayout';
import { isNativeApp } from '@/lib/native';

/** Staff of a company whose subscription has lapsed (owners go to the subscription page instead). */
export default function Inactive({ message, companyName }) {
    return (
        <GuestLayout>
            <Head title="Subscription inactive" />
            <div className="mx-auto w-full max-w-md space-y-5 py-16 text-center">
                <Lock className="mx-auto h-10 w-10 text-muted-foreground" />
                <h1 className="text-2xl font-bold">{companyName} is not available</h1>
                <p className="text-muted-foreground">{isNativeApp ? 'This account is not active right now. Contact your company owner or SoiPOS support.' : `${message} Ask your company owner to renew the subscription.`}</p>
                <Link href={route('logout')} method="post" as="button" className="inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">
                    <LogOut className="h-4 w-4" />Log out
                </Link>
            </div>
        </GuestLayout>
    );
}
