import { Head, useForm, usePage } from '@inertiajs/react';
import { Loader2, ShoppingBasket, UtensilsCrossed } from 'lucide-react';
import GuestLayout from '@/Layouts/GuestLayout';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const TYPES = [
    { key: 'retail', icon: ShoppingBasket, title: t('Mini market or shop'), text: t('Customers bring items to the counter and pay straight away.') },
    { key: 'restaurant', icon: UtensilsCrossed, title: t('Restaurant or cafe'), text: t('Customers sit at a table, order through a waiter or a QR code, and pay at the end.') },
];

/** First screen after sign-up. The answer decides how selling works. */
export default function Onboarding() {
    const { auth: { user }, company } = usePage().props;
    const form = useForm({ business_type: '', tables: '10' });
    const restaurant = form.data.business_type === 'restaurant';
    const submit = (e) => {
        e.preventDefault();
        form.transform((data) => ({ ...data, tables: restaurant ? data.tables : null }));
        form.post(route('onboarding.store'));
    };

    return (
        <GuestLayout>
            <Head title={t('Welcome')} />
            <form onSubmit={submit} className="mx-auto w-full max-w-3xl space-y-8 py-10 md:py-16">
                <div className="space-y-2">
                    <p className="text-muted-foreground">{t('Welcome, {{name}}', { name: user.name.split(' ')[0] })}</p>
                    <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">{company?.name ? t('What kind of business is {{name}}?', { name: company.name }) : t('What kind of business is yours?')}</h1>
                    <p className="text-muted-foreground">{t('We set up the POS to match. You can change this later in Settings.')}</p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2" role="radiogroup" aria-label={t('Type of business')}>
                    {TYPES.map(({ key, icon: Icon, title, text }) => {
                        const chosen = form.data.business_type === key;
                        return (
                            <label key={key} className={cn('flex cursor-pointer flex-col gap-4 rounded-xl border-2 bg-background p-6 transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2', chosen ? 'border-primary' : 'border-border hover:border-primary/50')}>
                                <input type="radio" name="business_type" className="sr-only" value={key} checked={chosen} onChange={() => form.setData('business_type', key)} />
                                <span className={cn('flex h-14 w-14 items-center justify-center rounded-xl', chosen ? 'bg-primary text-primary-foreground' : 'bg-muted')}><Icon className="h-7 w-7" /></span>
                                <span>
                                    <span className="block text-xl font-semibold">{title}</span>
                                    <span className="mt-1 block text-sm text-muted-foreground">{text}</span>
                                </span>
                            </label>
                        );
                    })}
                </div>

                {restaurant && (
                    <div className="space-y-2 rounded-xl border bg-background p-6">
                        <Label htmlFor="tables">{t('How many tables do you have?')}</Label>
                        <Input id="tables" type="number" inputMode="numeric" min="0" max="100" className="max-w-32 text-lg" value={form.data.tables} onChange={(e) => form.setData('tables', e.target.value)} />
                        <p className="text-sm text-muted-foreground">{t('We number them 1, 2, 3. Rename, add or remove tables any time in Settings.')}</p>
                        {form.errors.tables && <p className="text-sm text-destructive">{form.errors.tables}</p>}
                    </div>
                )}

                {form.errors.business_type && <p className="text-sm text-destructive">{form.errors.business_type}</p>}
                <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={!form.data.business_type || form.processing}>
                    {form.processing && <Loader2 className="animate-spin" />}{t('Continue')}
                </Button>
            </form>
        </GuestLayout>
    );
}
