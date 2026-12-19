import { Head, Link, useForm } from '@inertiajs/react';
import { Check, Loader2 } from 'lucide-react';
import GuestLayout from '@/Layouts/GuestLayout';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { formatMoney } from '@/lib/format';

/** New customer: company, first store and the owner's login. */
export default function Register({ trialDays, pricing }) {
    const form = useForm({
        company_name: '',
        store_name: '',
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
        accept_terms: false,
    });

    const submit = (e) => {
        e.preventDefault();
        form.post(route('register.store'), { onError: () => form.reset('password', 'password_confirmation') });
    };
    const field = (key, label, props = {}, hint = null) => (
        <div className="space-y-2">
            <Label htmlFor={key}>{label}</Label>
            <Input id={key} value={form.data[key]} onChange={(e) => form.setData(key, e.target.value)} {...props} />
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            {form.errors[key] && <p className="text-sm text-destructive">{form.errors[key]}</p>}
        </div>
    );

    const priced = pricing.base_price > 0;

    return (
        <GuestLayout>
            <Head title="Start your free trial" />
            <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-8 py-8 md:py-16 lg:grid-cols-2 lg:gap-16">
                <div className="flex flex-col justify-center space-y-5">
                    <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">SoiPOS</h1>
                    <p className="text-lg text-muted-foreground">
                        {trialDays > 0 ? `Free for ${trialDays} days. No card needed.` : 'Set up your company in a minute.'}
                    </p>
                    <ul className="space-y-2 text-sm">
                        {['POS, receipts and invoices', 'Stock in / out and stock counts', 'Pre-order forms and joint events', 'One product list shared by all your stores'].map((t) => (
                            <li key={t} className="flex items-center gap-2"><Check className="h-4 w-4 text-primary" />{t}</li>
                        ))}
                    </ul>
                    {priced && (
                        <p className="text-sm text-muted-foreground">
                            After the trial: {pricing.currency} {formatMoney(pricing.base_price)} / month including 1 store
                            {pricing.extra_store_price > 0 && <>, plus {pricing.currency} {formatMoney(pricing.extra_store_price)} / month for each additional store</>}.
                        </p>
                    )}
                </div>

                <form onSubmit={submit} className="w-full min-w-0 space-y-5 md:rounded-lg md:bg-background md:p-8 md:shadow-xl">
                    <div className="space-y-1">
                        <h2 className="text-2xl font-bold">Start your free trial</h2>
                        <p className="text-sm text-muted-foreground">You will be the owner. Add your staff after signing in.</p>
                    </div>

                    {field('company_name', 'Company / business name', { placeholder: 'e.g. Kedai Runcit Ali Sdn Bhd', autoFocus: true })}
                    {field('store_name', 'First store', { placeholder: 'e.g. Kedai Ali Kuantan' }, 'You can add more stores later.')}

                    <div className="space-y-4 border-t pt-4">
                        {field('name', 'Your name', { autoComplete: 'name' })}
                        {field('email', 'Email', { type: 'email', autoComplete: 'username' }, 'You log in with this email.')}
                        <div className="grid gap-4 sm:grid-cols-2">
                            {field('password', 'Password', { type: 'password', autoComplete: 'new-password' }, 'At least 8 characters.')}
                            {field('password_confirmation', 'Confirm password', { type: 'password', autoComplete: 'new-password' })}
                        </div>
                    </div>

                    <label className="flex items-start gap-2 text-sm">
                        <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.accept_terms} onChange={(e) => form.setData('accept_terms', e.target.checked)} />
                        <span className="text-muted-foreground">
                            I understand that after the free trial the subscription is billed monthly, and the account is locked if a bill stays unpaid.
                            I have read the <a href={route('privacy')} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-foreground">privacy notice</a>.
                        </span>
                    </label>
                    {form.errors.accept_terms && <p className="text-sm text-destructive">{form.errors.accept_terms}</p>}

                    <Button type="submit" className="h-11 w-full" disabled={form.processing}>
                        {form.processing && <Loader2 className="animate-spin" />}Create my company
                    </Button>

                    <p className="border-t pt-4 text-center text-sm text-muted-foreground">
                        Already have an account? <Link href={route('login')} className="font-medium underline underline-offset-4 hover:text-foreground">Log in</Link>
                    </p>
                </form>
            </div>
        </GuestLayout>
    );
}
