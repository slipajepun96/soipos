import { useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, Check, Loader2, Plus } from 'lucide-react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import FormField from '@/Components/inventory/FormField';
import ProductTile from '@/Components/sales/ProductTile';
import PracticeSale from '@/Components/setup/PracticeSale';
import { SoldByField } from '@/Components/inventory/TrackStockField';
import { Button } from '@/Components/ui/button';
import { Input } from '@/Components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/Components/ui/select';
import { formatMoney, productLabel } from '@/lib/format';
import { scrollPageToTop } from '@/lib/navigation';
import { isRestaurant } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const STEPS = [t('Add a category'), t('Add a product'), t('Practise a sale')];
const SIZE_UNITS = ['Unit', 'Gram', 'KG', 'Milliliter', 'Liter', 'Meter'];
const NO_CATEGORY = '__none';

/** Setup guide for a new company: category, product, then a practice sale that is not saved. */
export default function Setup({ categories, products, availableStock, paymentMethods }) {
    const { store } = usePage().props;
    // Come back to where the owner stopped.
    const [step, setStep] = useState(() => (products.length ? 2 : categories.length ? 1 : 0));
    const done = [categories.length > 0, products.length > 0, false];

    const go = (next) => {
        setStep(next);
        scrollPageToTop();
    };

    return (
        <AuthenticatedLayout>
            <Head title={t('Setup')} />
            <div className="mx-auto max-w-5xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">{store?.name ? t('Set up {{name}}', { name: store.name }) : t('Set up your store')}</h1>
                        <p className="text-sm text-muted-foreground">{t('Three short steps and you are ready to sell.')}</p>
                    </div>
                    <Button variant="ghost" asChild><Link href={route('dashboard')}>{t('Do this later')}</Link></Button>
                </div>

                <ol className="grid grid-cols-3 gap-2" aria-label={t('Setup steps')}>
                    {STEPS.map((label, i) => (
                        <li key={label}>
                            <button
                                type="button"
                                onClick={() => go(i)}
                                aria-current={step === i ? 'step' : undefined}
                                className={cn(
                                    'flex h-full w-full flex-col items-start gap-2 rounded-lg border p-3 text-left text-sm font-medium transition-colors sm:flex-row sm:items-center',
                                    step === i ? 'border-primary bg-background' : 'bg-transparent text-muted-foreground hover:bg-background',
                                )}
                            >
                                <span className={cn(
                                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums',
                                    (done[i] || step === i) && 'border-primary bg-primary text-primary-foreground',
                                )}
                                >
                                    {done[i] ? <Check className="h-3.5 w-3.5" aria-label={t('Done')} /> : i + 1}
                                </span>
                                {label}
                            </button>
                        </li>
                    ))}
                </ol>

                {step === 0 && <CategoryStep categories={categories} onNext={() => go(1)} />}
                {step === 1 && <ProductStep categories={categories} products={products} onBack={() => go(0)} onNext={() => go(2)} />}
                {step === 2 && (
                    <PracticeSale
                        products={products}
                        availableStock={availableStock}
                        paymentMethods={paymentMethods}
                        onAddProduct={() => go(1)}
                        onFinish={(next) => router.post(route('setup.complete'), { next })}
                    />
                )}
            </div>
        </AuthenticatedLayout>
    );
}

function StepLayout({ title, description, children, aside }) {
    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className="min-w-0 space-y-5 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
                <div className="space-y-1">
                    <h2 className="text-lg font-semibold">{title}</h2>
                    <p className="text-sm text-muted-foreground">{description}</p>
                </div>
                {children}
            </section>
            <aside className="min-w-0 space-y-3 rounded-xl border p-5">{aside}</aside>
        </div>
    );
}

const WhereLater = ({ children }) => <p className="border-t pt-3 text-sm text-muted-foreground">{children}</p>;

function CategoryStep({ categories, onNext }) {
    const form = useForm({ name: '' });
    const typed = form.data.name.trim();
    const submit = (e) => {
        e.preventDefault();
        form.post(route('setup.category'), { preserveScroll: true, preserveState: true, onSuccess: () => form.reset() });
    };

    return (
        <StepLayout
            title={t('Group your products')}
            description={t('A category keeps similar products together, such as Drinks, Snacks or Frozen food.')}
            aside={(
                <>
                    <h3 className="text-sm font-medium">{t('On the POS')}</h3>
                    <p className="text-sm text-muted-foreground">{t('Categories become buttons above your products. Tap one to see only that group.')}</p>
                    <div className="flex flex-wrap gap-2">
                        {[t('All'), ...categories.map((c) => c.product_categories_name), ...(typed ? [typed] : [])].map((name, i) => (
                            <span
                                key={`${name}-${i}`}
                                className={cn('max-w-full truncate rounded-full border px-3 py-1 text-sm font-medium', i === 0 ? 'border-primary bg-primary text-primary-foreground' : 'bg-background')}
                            >
                                {name}
                            </span>
                        ))}
                    </div>
                    <WhereLater>{t('Later, find this in Inventory → Products → Product Categories.')}</WhereLater>
                </>
            )}
        >
            <form onSubmit={submit}>
                <FormField label={t('Category name')} htmlFor="name" required error={form.errors.name}>
                    <div className="flex gap-2">
                        <Input id="name" autoFocus maxLength={255} value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} placeholder={t('Drinks')} />
                        <Button type="submit" variant={categories.length ? 'outline' : 'default'} disabled={form.processing || !typed}>
                            {form.processing ? <Loader2 className="animate-spin" /> : <Plus />}{t('Add')}
                        </Button>
                    </div>
                </FormField>
            </form>

            {categories.length > 0 && (
                <ul className="divide-y rounded-md border text-sm">
                    {categories.map((c) => <li key={c.id} className="px-3 py-2">{c.product_categories_name}</li>)}
                </ul>
            )}

            <div className="flex justify-end">
                <Button variant={categories.length ? 'default' : 'ghost'} onClick={onNext}>
                    {categories.length ? t('Next: add a product') : t('Skip, I don’t need categories')}<ArrowRight />
                </Button>
            </div>
        </StepLayout>
    );
}

function ProductStep({ categories, products, onBack, onNext }) {
    const restaurant = isRestaurant(usePage().props.company);
    const form = useForm({
        product_name: '',
        product_category_id: categories[0]?.id ?? '',
        sold_by: 'unit',
        product_num_of_measure: '1',
        product_unit: 'Unit',
        product_price: '',
        track_stock: !restaurant, // food is made to order
        opening_stock: '',
        unit_cost: '',
        product_low_stock_limit: '5',
    });
    const { data, setData, errors } = form;
    const weighed = data.sold_by === 'weight';
    const unit = weighed ? 'kg' : 'units';

    const submit = (e) => {
        e.preventDefault();
        form.post(route('setup.product'), {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => form.reset('product_name', 'product_price', 'opening_stock', 'unit_cost'),
        });
    };
    const number = (key, props = {}) => (
        <Input id={key} type="number" inputMode="decimal" min="0" step="0.01" value={data[key]} onChange={(e) => setData(key, e.target.value)} {...props} />
    );

    return (
        <StepLayout
            title={t('Add something you sell')}
            description={t('Start with one product. You can add the rest now or later.')}
            aside={(
                <>
                    <h3 className="text-sm font-medium">{t('On the POS')}</h3>
                    <div className="pointer-events-none max-w-[200px]" inert="">
                        <ProductTile
                            product={{ ...data, product_name: data.product_name.trim() || t('Product name') }}
                            stock={data.track_stock ? Number(data.opening_stock || 0) : Infinity}
                            inCart={0}
                            onAdd={() => {}}
                        />
                    </div>
                    {data.track_stock && !(Number(data.opening_stock) > 0) && (
                        <p className="text-sm text-muted-foreground">{t('With no stock on hand, the POS shows “Out of stock” and you cannot sell it yet.')}</p>
                    )}
                    <WhereLater>{t('Later, use Inventory → Products to add photos, barcodes and sets (Bakul). Use Inventory → Stock In when new stock arrives.')}</WhereLater>
                </>
            )}
        >
            <form onSubmit={submit} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label={t('Product name')} htmlFor="product_name" required error={errors.product_name}>
                        <Input id="product_name" autoFocus required maxLength={255} value={data.product_name} onChange={(e) => setData('product_name', e.target.value)} placeholder={t('Iced coffee')} />
                    </FormField>
                    <FormField label={t('Category')} htmlFor="product_category_id" error={errors.product_category_id}>
                        <Select value={data.product_category_id || NO_CATEGORY} onValueChange={(v) => setData('product_category_id', v === NO_CATEGORY ? '' : v)}>
                            <SelectTrigger id="product_category_id"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NO_CATEGORY}>{t('No category')}</SelectItem>
                                {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.product_categories_name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </FormField>
                </div>

                <SoldByField data={data} setData={setData} />

                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label={weighed ? t('Selling price per kg (RM)') : t('Selling price (RM)')} htmlFor="product_price" required error={errors.product_price}>
                        {number('product_price', { required: true, placeholder: '0.00' })}
                    </FormField>
                    {!weighed && (
                        <FormField
                            label={t('Size of one unit')}
                            htmlFor="product_num_of_measure"
                            required
                            error={errors.product_num_of_measure || errors.product_unit}
                            hint={t('For example 500 Milliliter. Keep 1 Unit if size does not matter.')}
                        >
                            <div className="grid grid-cols-2 gap-2">
                                {number('product_num_of_measure', { required: true, step: 'any' })}
                                <Select value={data.product_unit} onValueChange={(v) => setData('product_unit', v)}>
                                    <SelectTrigger className="mt-0" aria-label={t('Size unit')}><SelectValue /></SelectTrigger>
                                    <SelectContent>{SIZE_UNITS.map((u) => <SelectItem key={u} value={u}>{t(u)}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </FormField>
                    )}
                </div>

                <div className="space-y-4 border-t pt-5">
                    <label className="flex items-start gap-3 text-sm">
                        <input
                            type="checkbox"
                            checked={data.track_stock}
                            onChange={(e) => setData('track_stock', e.target.checked)}
                            className="mt-0.5 rounded border-input text-primary focus:ring-ring"
                        />
                        <span>
                            <span className="block font-medium">{t('Keep count of stock')}</span>
                            <span className="text-muted-foreground">{t('Each sale takes stock out. Turn this off for items that never run out, such as made-to-order food.')}</span>
                        </span>
                    </label>
                    {data.track_stock && (
                        <div className="grid items-start gap-4 sm:grid-cols-3">
                            <FormField label={t('Stock on hand ({{unit}})', { unit })} htmlFor="opening_stock" error={errors.opening_stock} hint={t('What you have today.')}>
                                {number('opening_stock', { step: weighed ? '0.001' : '1', placeholder: '0' })}
                            </FormField>
                            <FormField label={weighed ? t('Cost per kg (RM)') : t('Cost per unit (RM)')} htmlFor="unit_cost" error={errors.unit_cost} hint={t('What you paid. Used for stock value.')}>
                                {number('unit_cost', { placeholder: '0.00' })}
                            </FormField>
                            <FormField label={t('Low stock limit ({{unit}})', { unit })} htmlFor="product_low_stock_limit" required error={errors.product_low_stock_limit} hint={t('Warns you at this level.')}>
                                {number('product_low_stock_limit', { required: true, step: weighed ? '0.001' : '1' })}
                            </FormField>
                        </div>
                    )}
                </div>

                <Button type="submit" variant={products.length ? 'outline' : 'default'} disabled={form.processing}>
                    {form.processing ? <Loader2 className="animate-spin" /> : <Plus />}
                    {products.length ? t('Add another product') : t('Add product')}
                </Button>
            </form>

            {products.length > 0 && (
                <div className="space-y-2">
                    <h3 className="text-sm font-medium">{t('Recently added')}</h3>
                    <ul className="divide-y rounded-md border text-sm">
                        {products.map((p) => (
                            <li key={p.id} className="flex justify-between gap-3 px-3 py-2">
                                <span className="min-w-0 truncate">{productLabel(p)}</span>
                                <span className="shrink-0 tabular-nums">RM {formatMoney(p.product_price)}{p.sold_by === 'weight' && '/kg'}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <div className="flex justify-between">
                <Button variant="ghost" onClick={onBack}><ArrowLeft />{t('Back')}</Button>
                <Button variant={products.length ? 'default' : 'ghost'} onClick={onNext}>
                    {products.length ? t('Next: practise a sale') : t('Skip to the POS lesson')}<ArrowRight />
                </Button>
            </div>
        </StepLayout>
    );
}
