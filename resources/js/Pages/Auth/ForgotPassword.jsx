import { Head, Link, useForm } from '@inertiajs/react';
import { Loader2 } from 'lucide-react';
import GuestLayout from '@/Layouts/GuestLayout';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { t } from '@/lib/i18n';

/** Ask for a password reset link by email. */
export default function ForgotPassword({ status }) {
    const form = useForm({ email: '' });
    const submit = (e) => { e.preventDefault(); form.post(route('password.email')); };

    return (
        <GuestLayout>
            <Head title={t('Forgot password')} />
            <form onSubmit={submit} className="mx-auto my-10 w-full max-w-md space-y-5 md:my-20 md:rounded-lg md:bg-background md:p-8 md:shadow-xl">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold">{t('Forgot password')}</h1>
                    <p className="text-sm text-muted-foreground">
                        {t('Enter your email and we will send a link to choose a new password. Staff can also ask their company owner to set a new one.')}
                    </p>
                </div>
                {status && <p className="rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{status}</p>}
                <div className="space-y-2">
                    <Label htmlFor="email">{t('Email')}</Label>
                    <Input id="email" type="email" autoComplete="username" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} className="h-11" autoFocus />
                    {form.errors.email && <p className="text-sm text-destructive">{form.errors.email}</p>}
                </div>
                <Button type="submit" className="h-11 w-full" disabled={form.processing}>
                    {form.processing && <Loader2 className="animate-spin" />}{t('Send reset link')}
                </Button>
                <p className="text-center text-sm"><Link href={route('login')} className="underline underline-offset-4">{t('Back to log in')}</Link></p>
            </form>
        </GuestLayout>
    );
}
