import { useForm } from '@inertiajs/react';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';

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
                <h2 className="text-lg font-medium">Change password</h2>
                <p className="mt-1 text-sm text-muted-foreground">At least 8 characters.</p>
            </header>
            <form onSubmit={submit} className="mt-6 space-y-4">
                {field('current_password', 'Current password', 'current-password')}
                {field('password', 'New password', 'new-password')}
                {field('password_confirmation', 'Confirm new password', 'new-password')}
                <Button type="submit" disabled={form.processing}>Change password</Button>
            </form>
        </section>
    );
}
