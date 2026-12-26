import { Head, Link, useForm } from '@inertiajs/react';
import { Check, Loader2 } from 'lucide-react';
import GuestLayout from '@/Layouts/GuestLayout';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { formatMoney } from '@/lib/format';
import { planList } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { Trans, t } from '@/lib/i18n';

/** New customer: company, first store and the owner's login. */
export default function Register({ plan, trialDays, pricing }) {
    const form = useForm({
        plan,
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

    const plans = planList(pricing);
    const chosen = plans.find((p) => p.key === form.data.plan);
    const business = chosen.key === 'business';
    const trial = business && trialDays > 0;
    const title = trial ? t('Start your free trial') : t('Create your account');

    return (
        <GuestLayout>
            <Head title={title} />
            <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-8 py-8 md:py-16 lg:grid-cols-2 lg:gap-16">
                <div className="flex flex-col justify-center space-y-5">
                    <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">SoiPOS</h1>
                    <p className="text-lg text-muted-foreground">
                        {trial ? t('Free for {{trialDays}} days. No card needed.', { trialDays }) : business ? t('Set up your company in a minute.') : t('Free for one store. No card needed.')}
                    </p>
                    <ul className="space-y-2 text-sm">
                        {chosen.points.map((point) => (
                            <li key={point} className="flex items-center gap-2"><Check className="h-4 w-4 text-primary" />{point}</li>
                        ))}
                    </ul>
                    {business && pricing.base_price > 0 && (
                        <p className="text-sm text-muted-foreground">
                            {[
                                t(trial ? 'After the trial: {{price}} / month.' : 'Price: {{price}} / month.', { price: `${pricing.currency} ${formatMoney(pricing.base_price)}` }),
                                pricing.extra_store_price > 0 && t('Each additional store: {{price}} / month.', { price: `${pricing.currency} ${formatMoney(pricing.extra_store_price)}` }),
                            ].filter(Boolean).join(' ')}
                        </p>
                    )}
                </div>

                <form onSubmit={submit} className="w-full min-w-0 space-y-5 md:rounded-lg md:bg-background md:p-8 md:shadow-xl">
                    <div className="space-y-1">
                        <h2 className="text-2xl font-bold">{title}</h2>
                        <p className="text-sm text-muted-foreground">{t('You will be the owner. Add your staff after signing in.')}</p>
                    </div>

                    <fieldset className="grid grid-cols-2 gap-3">
                        <legend className="mb-2 text-sm font-medium">{t('Plan')}</legend>
                        {plans.map((p) => (
                            <label key={p.key} className={cn('cursor-pointer rounded-md border p-3 text-sm focus-within:ring-2 focus-within:ring-ring', form.data.plan === p.key && 'border-primary bg-primary/5')}>
                                <input type="radio" name="plan" value={p.key} checked={form.data.plan === p.key} onChange={() => form.setData('plan', p.key)} className="sr-only" />
                                <span className="block font-medium">{p.name}</span>
                                <span className="text-muted-foreground">{p.price > 0 ? t('{{currency}} {{price}} / month', { currency: pricing.currency, price: formatMoney(p.price) }) : p.key === 'essential' ? t('Free') : t('All features')}</span>
                            </label>
                        ))}
                    </fieldset>

                    {field('company_name', t('Company / business name'), { placeholder: t('e.g. Kedai Runcit Ali Sdn Bhd'), autoFocus: true })}
                    {field('store_name', t('First store'), { placeholder: t('e.g. Kedai Ali Kuantan') }, business ? t('You can add more stores later.') : null)}

                    <div className="space-y-4 border-t pt-4">
                        {field('name', t('Your name'), { autoComplete: 'name' })}
                        {field('email', t('Email'), { type: 'email', autoComplete: 'username' }, t('You log in with this email.'))}
                        <div className="grid gap-4 sm:grid-cols-2">
                            {field('password', t('Password'), { type: 'password', autoComplete: 'new-password' }, t('At least 8 characters.'))}
                            {field('password_confirmation', t('Confirm password'), { type: 'password', autoComplete: 'new-password' })}
                        </div>
                    </div>

                    <label className="flex items-start gap-2 text-sm">
                        <input type="checkbox" className="mt-0.5 rounded border-input" checked={form.data.accept_terms} onChange={(e) => form.setData('accept_terms', e.target.checked)} />
                        <span className="text-muted-foreground">
                            {!business ? t('I understand that the Essential plan is free for one store.')
                                : trial ? t('I understand that after the free trial the subscription is billed monthly, and the account is locked if a bill stays unpaid.')
                                    : t('I understand that the subscription is billed monthly, and the account is locked if a bill stays unpaid.')}{' '}
                            <Trans i18nKey="I have read the <a>privacy notice</a>." components={{ a: <a href={route('privacy')} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-foreground" /> }} />
                        </span>
                    </label>
                    {form.errors.accept_terms && <p className="text-sm text-destructive">{form.errors.accept_terms}</p>}

                    <Button type="submit" className="h-11 w-full" disabled={form.processing}>
                        {form.processing && <Loader2 className="animate-spin" />}{t('Create my company')}
                    </Button>

                    <p className="border-t pt-4 text-center text-sm text-muted-foreground">
                        {t('Already have an account?')} <Link href={route('login')} className="font-medium underline underline-offset-4 hover:text-foreground">{t('Log in')}</Link>
                    </p>
                </form>
            </div>
        </GuestLayout>
    );
}
