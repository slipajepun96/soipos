import { useForm } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/Components/ui/card';
import { Input } from '@/Components/ui/input';
import { Label } from '@/Components/ui/label';
import { Textarea } from '@/Components/ui/textarea';

/** Master admin: subscription prices, trial, grace days, and where customers transfer money. */
export default function Pricing({ settings, currency, gateway }) {
    const form = useForm({
        base_price: settings.base_price ?? '0',
        extra_store_price: settings.extra_store_price ?? '0',
        essential_product_limit: settings.essential_product_limit ?? '30',
        business_store_limit: settings.business_store_limit ?? '3',
        trial_days: settings.trial_days ?? '7',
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
        <AdminLayout title="Pricing">
            <form onSubmit={submit} className="grid gap-4 lg:grid-cols-2">
                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">Subscription</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        {field('essential_product_limit', 'Essential product limit', { type: 'number', min: '1' }, 'Essential is free, for 1 store. Deactivated products do not count.')}
                        <div className="grid gap-3 sm:grid-cols-3">
                            {field('base_price', `Business per month (${currency})`, { type: 'number', step: '0.01', min: '0' }, 'All features.')}
                            {field('business_store_limit', 'Business store limit', { type: 'number', min: '1' }, 'Open stores per company.')}
                            {field('extra_store_price', `Each extra store (${currency})`, { type: 'number', step: '0.01', min: '0' }, '0 = one flat price.')}
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                            {field('trial_days', 'Free trial (days)', { type: 'number', min: '0' })}
                            {field('grace_days', 'Grace (days)', { type: 'number', min: '0' })}
                            {field('renewal_notice_days', 'Bill early (days)', { type: 'number', min: '0' })}
                        </div>
                        <p className="text-xs text-muted-foreground">
                            The next month's bill is issued "bill early" days before the paid month or trial ends. Unpaid this many grace days after it is due, the company is locked until it pays.
                            New prices apply to bills not yet paid and to all future bills. Companies already over a limit keep what they have but cannot add more.
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-base">Where customers pay</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-sm text-muted-foreground">Payment method: <span className="font-medium text-foreground">{gateway === 'manual' ? 'Bank transfer (you confirm each payment)' : gateway}</span></p>
                        {field('bank_name', 'Bank', { placeholder: 'e.g. Maybank' })}
                        {field('bank_account_no', 'Account number')}
                        {field('bank_account_name', 'Account name')}
                        <div className="space-y-2">
                            <Label htmlFor="payment_note">Note to customers</Label>
                            <Textarea id="payment_note" rows={3} value={form.data.payment_note} onChange={(e) => form.setData('payment_note', e.target.value)} placeholder="e.g. WhatsApp 012-345 6789 after paying." />
                        </div>
                    </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                    <CardHeader className="pb-2"><CardTitle className="text-base">Your business</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-sm text-muted-foreground">
                            Shown on the homepage and in the <a href={route('privacy')} target="_blank" rel="noreferrer" className="underline underline-offset-4">privacy notice (PDPA)</a> as the
                            business responsible for customers' data and who they contact about it.
                        </p>
                        <div className="grid gap-4 md:grid-cols-2">
                            {field('operator_name', 'Business name', { placeholder: 'e.g. SoiPOS Solutions Sdn Bhd' })}
                            {field('operator_reg_no', 'SSM registration no.', { placeholder: 'e.g. 202601012345 (1234567-X)' })}
                            {field('contact_email', 'Contact email (privacy & support)', { type: 'email' })}
                            {field('contact_phone', 'Contact phone')}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="operator_address">Business address</Label>
                            <Textarea id="operator_address" rows={2} value={form.data.operator_address} onChange={(e) => form.setData('operator_address', e.target.value)} />
                            {form.errors.operator_address && <p className="text-sm text-destructive">{form.errors.operator_address}</p>}
                        </div>
                    </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                    <CardHeader className="pb-2"><CardTitle className="text-base">Phone app</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-sm text-muted-foreground">Links behind the store buttons on the homepage. While a link is empty, its button says "Coming soon".</p>
                        <div className="grid gap-4 md:grid-cols-2">
                            {field('app_store_url', 'App Store link', { type: 'url', placeholder: 'https://apps.apple.com/…' })}
                            {field('google_play_url', 'Google Play link', { type: 'url', placeholder: 'https://play.google.com/…' })}
                        </div>
                    </CardContent>
                </Card>

                <div className="lg:col-span-2">
                    <Button type="submit" disabled={form.processing}>Save pricing</Button>
                </div>
            </form>
        </AdminLayout>
    );
}
