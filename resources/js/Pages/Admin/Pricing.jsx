import { useForm } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/Components/ui/card';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { Textarea } from '@/Components/ui/textarea';
import { Trans, t } from '@/lib/i18n';

/** Master admin: subscription prices, trial, grace days, and where customers transfer money. */
export default function Pricing({ settings, currency, gateway }) {
    const form = useForm({
        base_price: settings.base_price ?? '0',
        extra_store_price: settings.extra_store_price ?? '0',
        essential_product_limit: settings.essential_product_limit ?? '30',
        business_store_limit: settings.business_store_limit ?? '3',
        trial_days: settings.trial_days ?? '7',
        qr_ordering_price: settings.qr_ordering_price ?? '10',
        grace_days: settings.grace_days ?? '7',
        renewal_notice_days: settings.renewal_notice_days ?? '7',
        bank_name: settings.bank_name ?? '',
        bank_account_no: settings.bank_account_no ?? '',
        bank_account_name: settings.bank_account_name ?? '',
        payment_note: settings.payment_note ?? '',
        operator_name: settings.operator_name ?? '',
        operator_reg_no: settings.operator_reg_no ?? '',
        operator_address: settings.operator_address ?? '',
        contact_email: settings.contact_email ?? '',
        contact_phone: settings.contact_phone ?? '',
        app_store_url: settings.app_store_url ?? '',
        google_play_url: settings.google_play_url ?? '',
    });
    const submit = (e) => { e.preventDefault(); form.put(route('admin.pricing.update'), { preserveScroll: true }); };
    const field = (key, label, props = {}, hint = null) => (
        <div className="space-y-2">
            <Label htmlFor={key}>{label}</Label>
            <Input id={key} value={form.data[key]} onChange={(e) => form.setData(key, e.target.value)} {...props} />
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            {form.errors[key] && <p className="text-sm text-destructive">{form.errors[key]}</p>}
        </div>
    );

    return (
        <AdminLayout title={t('Pricing')}>
            <form onSubmit={submit} className="grid gap-4 lg:grid-cols-2">
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">{t('Subscription')}</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        {field('essential_product_limit', t('Essential product limit'), { type: 'number', min: '1' }, t('Essential is free, for 1 store. Deactivated products do not count.'))}
                        <div className="grid gap-3 sm:grid-cols-3">
                            {field('base_price', t('Business per month ({{currency}})', { currency }), { type: 'number', step: '0.01', min: '0' }, t('All features.'))}
                            {field('business_store_limit', t('Business store limit'), { type: 'number', min: '1' }, t('Open stores per company.'))}
                            {field('extra_store_price', t('Each extra store ({{currency}})', { currency }), { type: 'number', step: '0.01', min: '0' }, t('0 = one flat price.'))}
                        </div>
                        {field('qr_ordering_price', t('QR ordering per store, per month ({{currency}})', { currency }), { type: 'number', step: '0.01', min: '0' }, t('Add-on for restaurants on Business. 0 = included. Restaurants that already had tables keep it free.'))}
                        <div className="grid grid-cols-3 gap-3">
                            {field('trial_days', t('Free trial (days)'), { type: 'number', min: '0' })}
                            {field('grace_days', t('Grace (days)'), { type: 'number', min: '0' })}
                            {field('renewal_notice_days', t('Bill early (days)'), { type: 'number', min: '0' })}
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {t('The next month\'s bill is issued "bill early" days before the paid month or trial ends. Unpaid this many grace days after it is due, the company is locked until it pays. New prices apply to bills not yet paid and to all future bills. Companies already over a limit keep what they have but cannot add more.')}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">{t('Where customers pay')}</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-sm text-muted-foreground">{t('Payment method:')} <span className="font-medium text-foreground">{gateway === 'manual' ? t('Bank transfer (you confirm each payment)') : t('Stripe (confirmed by itself), and bank transfer if you fill in an account below')}</span></p>
                        {field('bank_name', t('Bank'), { placeholder: t('e.g. Maybank') })}
                        {field('bank_account_no', t('Account number'))}
                        {field('bank_account_name', t('Account name'))}
                        <div className="space-y-2">
                            <Label htmlFor="payment_note">{t('Note to customers')}</Label>
                            <Textarea id="payment_note" rows={3} value={form.data.payment_note} onChange={(e) => form.setData('payment_note', e.target.value)} placeholder={t('e.g. WhatsApp 012-345 6789 after paying.')} />
                        </div>
                    </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                    <CardHeader className="pb-2"><CardTitle className="text-base">{t('Your business')}</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-sm text-muted-foreground">
                            <Trans i18nKey="Shown on the homepage and in the <a>privacy notice (PDPA)</a> as the business responsible for customers' data and who they contact about it." components={{ a: <a href={route('privacy')} target="_blank" rel="noreferrer" className="underline underline-offset-4" /> }} />
                        </p>
                        <div className="grid gap-4 md:grid-cols-2">
                            {field('operator_name', t('Business name'), { placeholder: t('e.g. SoiPOS Solutions Sdn Bhd') })}
                            {field('operator_reg_no', t('SSM registration no.'), { placeholder: 'e.g. 202601012345 (1234567-X)' })}
                            {field('contact_email', t('Contact email (privacy & support)'), { type: 'email' })}
                            {field('contact_phone', t('Contact phone'))}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="operator_address">{t('Business address')}</Label>
                            <Textarea id="operator_address" rows={2} value={form.data.operator_address} onChange={(e) => form.setData('operator_address', e.target.value)} />
                            {form.errors.operator_address && <p className="text-sm text-destructive">{form.errors.operator_address}</p>}
                        </div>
                    </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                    <CardHeader className="pb-2"><CardTitle className="text-base">{t('Phone app')}</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-sm text-muted-foreground">{t('Links behind the store buttons on the homepage. While a link is empty, its button says "Coming soon".')}</p>
                        <div className="grid gap-4 md:grid-cols-2">
                            {field('app_store_url', t('App Store link'), { type: 'url', placeholder: 'https://apps.apple.com/…' })}
                            {field('google_play_url', t('Google Play link'), { type: 'url', placeholder: 'https://play.google.com/…' })}
                        </div>
                    </CardContent>
                </Card>

                <div className="lg:col-span-2">
                    <Button type="submit" disabled={form.processing}>{t('Save pricing')}</Button>
                </div>
            </form>
        </AdminLayout>
    );
}
