import { useForm } from '@inertiajs/react';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { t } from '@/lib/i18n';

/** Change your own password (needs the current one). */
export default function UpdatePasswordForm({ className = '' }) {
    const form = useForm({ current_password: '', password: '', password_confirmation: '' });
    const submit = (e) => {
        e.preventDefault();
        form.put(route('profile.password'), { preserveScroll: true, onSuccess: () => form.reset(), onError: () => form.reset('password', 'password_confirmation') });
    };
    const field = (key, label, autoComplete) => (
        <div className="space-y-2">
            <Label htmlFor={key}>{label}</Label>
            <Input id={key} type="password" autoComplete={autoComplete} value={form.data[key]} onChange={(e) => form.setData(key, e.target.value)} />
            {form.errors[key] && <p className="text-sm text-destructive">{form.errors[key]}</p>}
        </div>
    );

    return (
        <section className={className}>
            <header>
                <h2 className="text-lg font-medium">{t('Change password')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t('At least 8 characters.')}</p>
            </header>
            <form onSubmit={submit} className="mt-6 space-y-4">
                {field('current_password', t('Current password'), 'current-password')}
                {field('password', t('New password'), 'new-password')}
                {field('password_confirmation', t('Confirm new password'), 'new-password')}
                <Button type="submit" disabled={form.processing}>{t('Change password')}</Button>
            </form>
        </section>
    );
}
