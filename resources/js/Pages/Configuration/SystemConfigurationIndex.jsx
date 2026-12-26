import { useForm, usePage } from '@inertiajs/react';
import { Building2, ImageIcon, Landmark, Mail, MapPin, Phone, QrCode, ReceiptText, Store } from 'lucide-react';
import { Button } from '@/Components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/Components/ui/card';
import { Input } from '@/Components/ui/input';
import { Textarea } from '@/Components/ui/textarea';
import InventoryPage from '@/Components/inventory/InventoryPage';
import FormField from '@/Components/inventory/FormField';
import SettingsTabs from '@/Components/settings/SettingsTabs';
import DuitNowQrUpload from '@/Components/settings/DuitNowQrUpload';
import LogoUpload from '@/Components/settings/LogoUpload';
import { t } from '@/lib/i18n';

export default function SystemConfigurationIndex({ settings, logo }) {
    const isOwner = !!usePage().props.company?.is_owner;
    const form = useForm({
        store_name: settings.store_name ?? '',
        company_name: settings.company_name ?? '',
        company_reg_no: settings.company_reg_no ?? '',
        address: settings.address ?? '',
        phone: settings.phone ?? '',
        email: settings.email ?? '',
        receipt_footer: settings.receipt_footer ?? '',
        bank_name: settings.bank_name ?? '',
        bank_account_no: settings.bank_account_no ?? '',
        bank_account_name: settings.bank_account_name ?? '',
    });
    const { data, setData, errors } = form;

    const submit = (e) => {
        e.preventDefault();
        form.put(route('settings.update'), { preserveScroll: true });
    };

    const field = (name) => ({
        id: name,
        value: data[name],
        onChange: (e) => setData(name, e.target.value),
    });

    return (
        <InventoryPage title={t('Settings')} description={t('Store, company and bank details shown on receipts and invoices.')}>
            <SettingsTabs current="store" />
            <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><Store className="h-4 w-4" />{t('Store')}</CardTitle>
                            <CardDescription>{t('The name customers see at the top of the receipt.')}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <FormField label={t('Store name')} htmlFor="store_name" required error={errors.store_name}>
                                <Input {...field('store_name')} placeholder={t('e.g. Kedai Soi')} />
                            </FormField>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><Building2 className="h-4 w-4" />{t('Company')}</CardTitle>
                            <CardDescription>{t('The registered business behind the store.')}</CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4 md:grid-cols-2">
                            <FormField label={t('Company name')} htmlFor="company_name" required error={errors.company_name}>
                                <Input {...field('company_name')} placeholder={t('e.g. Soi Trading Sdn. Bhd.')} />
                            </FormField>
                            <FormField label={t('Registration no.')} htmlFor="company_reg_no" error={errors.company_reg_no} hint={t('Optional')}>
                                <Input {...field('company_reg_no')} placeholder={t('e.g. {{example}}', { example: '202301234567 (1234567-A)' })} />
                            </FormField>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><MapPin className="h-4 w-4" />{t('Contact')}</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4 md:grid-cols-2">
                            <FormField label={t('Address')} htmlFor="address" error={errors.address} className="md:col-span-2">
                                <Textarea {...field('address')} rows={3} placeholder={t('Street, postcode, city, state')} />
                            </FormField>
                            <FormField label={t('Phone number')} htmlFor="phone" error={errors.phone}>
                                <Input {...field('phone')} type="tel" placeholder={t('e.g. {{example}}', { example: '011-2345 6789' })} />
                            </FormField>
                            <FormField label={t('Email')} htmlFor="email" error={errors.email}>
                                <Input {...field('email')} type="email" placeholder={t('e.g. hello@store.com')} />
                            </FormField>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><ImageIcon className="h-4 w-4" />{t('Logo')}</CardTitle>
                            <CardDescription>{t("The company's logo, shared by all its stores.")}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <LogoUpload current={logo} canEdit={isOwner} />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><ReceiptText className="h-4 w-4" />{t('Receipt')}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <FormField label={t('Footer message')} htmlFor="receipt_footer" error={errors.receipt_footer}>
                                <Input {...field('receipt_footer')} placeholder={t('e.g. Thank you. Please come again.')} />
                            </FormField>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><Landmark className="h-4 w-4" />{t('Bank account')}</CardTitle>
                            <CardDescription>{t('Shown on invoices and at the POS when Bank Transfer is selected.')}</CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4 md:grid-cols-2">
                            <FormField label={t('Bank name')} htmlFor="bank_name" error={errors.bank_name}>
                                <Input {...field('bank_name')} placeholder={t('e.g. Maybank')} />
                            </FormField>
                            <FormField label={t('Account number')} htmlFor="bank_account_no" error={errors.bank_account_no}>
                                <Input {...field('bank_account_no')} inputMode="numeric" placeholder={t('e.g. {{example}}', { example: '5123 4567 8901' })} />
                            </FormField>
                            <FormField label={t('Account holder name')} htmlFor="bank_account_name" error={errors.bank_account_name} hint={t('Optional — defaults to the company name')} className="md:col-span-2">
                                <Input {...field('bank_account_name')} placeholder={data.company_name || t('e.g. Soi Trading Sdn. Bhd.')} />
                            </FormField>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><QrCode className="h-4 w-4" />{t('DuitNow QR')}</CardTitle>
                            <CardDescription>{t('Shown to customers at the POS for e-wallet payments.')}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <DuitNowQrUpload current={settings.duitnow_qr} />
                        </CardContent>
                    </Card>

                    <div className="flex items-center justify-end gap-3">
                        {form.recentlySuccessful && <span className="text-sm text-muted-foreground">{t('Saved.')}</span>}
                        <Button type="button" variant="outline" disabled={!form.isDirty || form.processing} onClick={() => form.reset()}>
                            {t('Reset')}
                        </Button>
                        <Button type="submit" disabled={!form.isDirty || form.processing}>
                            {form.processing ? t('Saving…') : t('Save settings')}
                        </Button>
                    </div>
                </div>

                <div className="lg:sticky lg:top-6 lg:self-start">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('Receipt preview')}</p>
                    <div className="rounded-lg border bg-background p-5 font-mono text-xs shadow-sm">
                        <div className="space-y-0.5 text-center">
                            {logo && <img src={logo} alt="" className="mx-auto mb-2 max-h-12 max-w-[60%] object-contain grayscale" />}
                            <p className="text-sm font-bold">{data.store_name || t('Store name')}</p>
                            {data.company_name && (
                                <p>
                                    {data.company_name}
                                    {data.company_reg_no && <span className="text-muted-foreground"> ({data.company_reg_no})</span>}
                                </p>
                            )}
                            {data.address && <p className="whitespace-pre-line text-muted-foreground">{data.address}</p>}
                            {data.phone && (
                                <p className="flex items-center justify-center gap-1 text-muted-foreground"><Phone className="h-3 w-3" />{data.phone}</p>
                            )}
                            {data.email && (
                                <p className="flex items-center justify-center gap-1 text-muted-foreground"><Mail className="h-3 w-3" />{data.email}</p>
                            )}
                        </div>
                        <div className="my-3 border-t border-dashed" />
                        <div className="flex justify-between"><span>{t('Item × 1')}</span><span>10.00</span></div>
                        <div className="my-3 border-t border-dashed" />
                        <div className="flex justify-between font-bold"><span>{t('TOTAL (RM)')}</span><span>10.00</span></div>
                        <div className="my-3 border-t border-dashed" />
                        <p className="text-center">{data.receipt_footer}</p>
                    </div>
                </div>
            </form>
        </InventoryPage>
    );
}
