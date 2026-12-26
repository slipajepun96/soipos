import { Head, useForm } from '@inertiajs/react';
import { Loader2 } from 'lucide-react';
import GuestLayout from '@/Layouts/GuestLayout';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { t } from '@/lib/i18n';

/** Choose a new password from the emailed link. */
export default function ResetPassword({ token, email }) {
    const form = useForm({ token, email, password: '', password_confirmation: '' });
    const submit = (e) => {
        e.preventDefault();
        form.post(route('password.store'), { onFinish: () => form.reset('password', 'password_confirmation') });
    };

    return (
        <GuestLayout>
            <Head title={t('Choose a new password')} />
            <form onSubmit={submit} className="mx-auto my-10 w-full max-w-md space-y-5 md:my-20 md:rounded-lg md:bg-background md:p-8 md:shadow-xl">
                <h1 className="text-2xl font-bold">{t('Choose a new password')}</h1>
                <div className="space-y-2">
                    <Label htmlFor="email">{t('Email')}</Label>
                    <Input id="email" type="email" autoComplete="username" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} className="h-11" />
                    {form.errors.email && <p className="text-sm text-destructive">{form.errors.email}</p>}
                </div>
                <div className="space-y-2">
                    <Label htmlFor="password">{t('New password')}</Label>
                    <Input id="password" type="password" autoComplete="new-password" value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} className="h-11" autoFocus />
                    {form.errors.password && <p className="text-sm text-destructive">{form.errors.password}</p>}
                </div>
                <div className="space-y-2">
                    <Label htmlFor="password_confirmation">{t('Confirm new password')}</Label>
                    <Input id="password_confirmation" type="password" autoComplete="new-password" value={form.data.password_confirmation} onChange={(e) => form.setData('password_confirmation', e.target.value)} className="h-11" />
                </div>
                <Button type="submit" className="h-11 w-full" disabled={form.processing}>
                    {form.processing && <Loader2 className="animate-spin" />}{t('Save new password')}
                </Button>
            </form>
        </GuestLayout>
    );
}
