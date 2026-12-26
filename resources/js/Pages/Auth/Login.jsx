import { Head, Link, useForm } from '@inertiajs/react';
import { Loader2 } from 'lucide-react';
import GuestLayout from '@/Layouts/GuestLayout';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { hasAppPos } from '@/lib/appPos';
import { isNativeApp } from '@/lib/native';
import { t } from '@/lib/i18n';

/** Company owners and staff: email and password. The store is chosen afterwards. */
export default function Login({ status }) {
    const form = useForm({ email: '', password: '', remember: true });

    const submit = (e) => {
        e.preventDefault();
        form.post(route('login.store'), { onFinish: () => form.reset('password') });
    };

    return (
        <GuestLayout>
            <Head title={t('Log in')} />
            <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-8 py-8 md:py-16 lg:grid-cols-2 lg:gap-16">
                <div className="flex flex-col justify-center">
                    <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl lg:text-6xl">SoiPOS</h1>
                    <p className="mt-3 text-lg text-muted-foreground">{t('Point of sale, stock and pre-orders for your stores.')}</p>
                </div>

                <form onSubmit={submit} className="w-full min-w-0 space-y-5 md:rounded-lg md:bg-background md:p-8 md:shadow-xl">
                    <div className="space-y-1">
                        <h2 className="text-2xl font-bold">{t('Log in')}</h2>
                        <p className="text-sm text-muted-foreground">{t('Use the email and password your company gave you.')}</p>
                    </div>

                    {status && <p className="rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{status}</p>}

                    <div className="space-y-2">
                        <Label htmlFor="email">{t('Email')}</Label>
                        <Input id="email" type="email" autoComplete="username" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} className="h-11" autoFocus={!isNativeApp} />
                        {form.errors.email && <p className="text-sm text-destructive">{form.errors.email}</p>}
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="password">{t('Password')}</Label>
                            <Link href={route('password.request')} className="text-xs text-muted-foreground underline-offset-4 hover:underline">{t('Forgot password?')}</Link>
                        </div>
                        <Input id="password" type="password" autoComplete="current-password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} className="h-11" />
                        {form.errors.password && <p className="text-sm text-destructive">{form.errors.password}</p>}
                    </div>

                    {!hasAppPos && ( // the app always stays signed in
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" className="rounded border-input" checked={form.data.remember} onChange={(e) => form.setData('remember', e.target.checked)} />
                            {t('Keep me logged in on this device')}
                        </label>
                    )}

                    <Button type="submit" className="h-11 w-full" disabled={form.processing}>
                        {form.processing && <Loader2 className="animate-spin" />}{t('Log in')}
                    </Button>

                    {!isNativeApp && (
                        <div className="rounded-md border bg-muted/50 p-4 text-sm">
                            <p className="font-medium">{t('New to SoiPOS?')}</p>
                            <p className="mt-1 text-muted-foreground">{t('Set up your company and first store in a minute.')}</p>
                            <Link href={route('register')} className="mt-2 inline-block font-medium underline underline-offset-4">{t('Start a free trial')}</Link>
                        </div>
                    )}

                    <p className="border-t pt-4 text-center text-xs text-muted-foreground">
                        {!isNativeApp && <><Link href={route('landing')} className="underline hover:text-foreground">{t('About SoiPOS')}</Link>{' · '}</>}
                        <Link href={route('privacy')} className="underline hover:text-foreground">{t('Privacy')}</Link>
                        {!isNativeApp && <>{' · '}<Link href={route('admin.login')} className="underline hover:text-foreground">{t('Admin login')}</Link></>}
                    </p>
                </form>
            </div>
        </GuestLayout>
    );
}
