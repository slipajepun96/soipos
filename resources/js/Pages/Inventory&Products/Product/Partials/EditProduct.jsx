import { useEffect, useState } from 'react';
import TaxRateField from '@/Components/inventory/TaxRateField';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import TrackStockField, { SoldByField } from '@/Components/inventory/TrackStockField';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogDescription,
} from '@/Components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/Components/ui/select";
import { useForm } from '@inertiajs/react';
import ProductImageInput from '@/Components/inventory/ProductImageInput';
import { t } from '@/lib/i18n';

const NO_CATEGORY = '__none';

const bundleItemsOf = (product) => (product.bundle_items ?? []).map((i) => ({ product_id: i.component_product_id, quantity: i.quantity }));

export default function EditProduct({ product, product_categories, products = [] }) {
    const { data, setData, post, processing, errors, reset } = useForm({
        id: product.id || '',
        product_category_id: product.product_category_id || '',
        product_name: product.product_name || '',
        product_unit: product.product_unit || '',
        product_sku_code: product.product_sku_code || '',
        product_image: null,
        remove_image: false,
        product_code: product.product_code || '',
        product_description: product.product_description || '',
        product_price: product.product_price || '',
        product_num_of_measure: product.product_num_of_measure || '',
        product_supplier_id: product.product_supplier_id || '',
        product_low_stock_limit: product.product_low_stock_limit || '',
        track_stock: product.track_stock !== false && product.track_stock !== 0,
        is_bundle: !!product.is_bundle,
        sold_by: product.sold_by || 'unit',
        bundle_items: bundleItemsOf(product),
        tax_rate: product.tax_rate ?? '',
    });

    const [isDialogOpen, setIsDialogOpen] = useState(false);

    useEffect(() => {
        setData({
            id: product.id,
            product_category_id: product.product_category_id || '',
            product_name: product.product_name || '',
            product_unit: product.product_unit || '',
            product_sku_code: product.product_sku_code || '',
            product_image: null,
        remove_image: false,
            product_code: product.product_code || '',
            product_description: product.product_description || '',
            product_price: product.product_price || '',
            product_num_of_measure: product.product_num_of_measure || '',
            product_supplier_id: product.product_supplier_id || '',
            product_low_stock_limit: product.product_low_stock_limit || '',
            track_stock: product.track_stock !== false && product.track_stock !== 0,
            is_bundle: !!product.is_bundle,
            sold_by: product.sold_by || 'unit',
            bundle_items: bundleItemsOf(product),
            tax_rate: product.tax_rate ?? '',
        });
    }, [product, setData]);

    const submit = (e) => {
        e.preventDefault();

        post(route('product.updateProduct'), {
            preserveScroll: true,
            onSuccess: () => {
                setIsDialogOpen(false);
            },
        });
    };

    const handleDialogClose = (isOpen) => {
        setIsDialogOpen(isOpen);

        if (!isOpen) {
            reset();
        }
    };

    return (
        <Dialog open={isDialogOpen} onOpenChange={handleDialogClose}>
            <DialogTrigger asChild>
                <PrimaryButton variant="outline">{t('Edit')}</PrimaryButton>
            </DialogTrigger>
            <DialogContent className="max-h-[92dvh] max-w-xl overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{t('Edit Product')}</DialogTitle>
                    <DialogDescription>
                        {Object.keys(errors).length > 0 && (
                            <div className="rounded-lg bg-destructive/10 p-2 text-destructive">
                                {Object.values(errors).map((error, i) => (
                                    <p key={i}>{error}</p>
                                ))}
                            </div>
                        )}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit}>
                    <div className="items-center space-y-2">
                        <div>
                            <InputLabel htmlFor="product_image" value={t('Photo')} />
                            <div className="mt-1">
                                <ProductImageInput
                                    currentUrl={product.product_img_address}
                                    error={errors.product_image}
                                    onChange={({ file, remove }) => setData((d) => ({ ...d, product_image: file, remove_image: remove }))}
                                />
                            </div>
                        </div>
                        <div className="grid flex-1 gap-2">
                            <div>
                                <InputLabel
                                    htmlFor="product_name"
                                    value={
                                        <>
                                            {t('Name of Product')}<span className="text-destructive">*</span>
                                        </>
                                    }
                                />
                                <TextInput
                                    id="product_name"
                                    name="product_name"
                                    value={data.product_name}
                                    className="mt-1 block w-full"
                                    onChange={(e) => setData('product_name', e.target.value)}
                                    required
                                />
                                <InputError message={errors.product_name} className="mt-2" />
                            </div>
                        </div>
                        <SoldByField data={data} setData={setData} />
                        {data.sold_by !== 'weight' && <p className="text-xs text-muted-foreground">{t('Size only describes one unit (e.g. 500 Milliliter bottle). Stock, sales and orders are always counted in units.')}</p>}
                        <div className="grid flex-1 gap-2 md:grid-cols-3">
                            {data.sold_by !== 'weight' && (<>
                            <div>
                                <InputLabel
                                    htmlFor="product_num_of_measure"
                                    value={
                                        <>
                                            {t('Size')}<span className="text-destructive">*</span>
                                        </>
                                    }
                                />
                                <TextInput
                                    id="product_num_of_measure"
                                    name="product_num_of_measure"
                                    value={data.product_num_of_measure}
                                    className="mt-1 block w-full"
                                    onChange={(e) => setData('product_num_of_measure', e.target.value)}
                                    required
                                />
                                <InputError message={errors.product_num_of_measure} className="mt-2" />
                            </div>
                            <div>
                                <InputLabel
                                    htmlFor="product_unit"
                                    value={
                                        <>
                                            {t('Size Unit')}<span className="text-destructive">*</span>
                                        </>
                                    }
                                />
                                <Select value={data.product_unit} onValueChange={(value) => setData('product_unit', value)}>
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder={t('Select size unit')} />
                                    </SelectTrigger>
                                    <SelectContent id="product_unit" name="product_unit">
                                        <SelectItem value="KG">{t('KG')}</SelectItem>
                                        <SelectItem value="Gram">{t('Gram')}</SelectItem>
                                        <SelectItem value="Liter">{t('Liter')}</SelectItem>
                                        <SelectItem value="Milliliter">{t('Milliliter')}</SelectItem>
                                        <SelectItem value="Meter">{t('Meter')}</SelectItem>
                                        <SelectItem value="Unit">{t('Unit')}</SelectItem>
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.product_unit} className="mt-2" />
                            </div>
                            </>)}
                            <div>
                                <InputLabel
                                    htmlFor="product_price"
                                    value={
                                        <>
                                            {data.sold_by === 'weight' ? t('Price per kg (RM)') : t('Sales Price (RM)')}<span className="text-destructive">*</span>
                                        </>
                                    }
                                />
                                <TextInput
                                    id="product_price"
                                    name="product_price"
                                    value={data.product_price}
                                    className="mt-1 block w-full"
                                    onChange={(e) => setData('product_price', e.target.value)}
                                    required
                                />
                                <InputError message={errors.product_price} className="mt-2" />
                            </div>
                        </div>
                        <div className="grid flex-1 gap-2 md:grid-cols-2">
                            <div>
                                <InputLabel htmlFor="product_sku_code" value={<>{t('SKU Code')}</>} />
                                <TextInput
                                    id="product_sku_code"
                                    name="product_sku_code"
                                    value={data.product_sku_code}
                                    className="mt-1 block w-full"
                                    onChange={(e) => setData('product_sku_code', e.target.value)}
                                />
                                <InputError message={errors.product_sku_code} className="mt-2" />
                            </div>
                            <div>
                                <InputLabel htmlFor="product_code" value={<>{t('Barcode')}</>} />
                                <TextInput
                                    id="product_code"
                                    name="product_code"
                                    value={data.product_code}
                                    className="mt-1 block w-full"
                                    onChange={(e) => setData('product_code', e.target.value)}
                                />
                                <InputError message={errors.product_code} className="mt-2" />
                            </div>
                        </div>
                        <div className="grid flex-1 gap-2">
                            <div>
                                <InputLabel
                                    htmlFor="product_category_id"
                                    value={
                                        <>
                                            {t('Product Category')} <span className="text-muted-foreground">({t('optional')})</span>
                                        </>
                                    }
                                />
                                <Select
                                    value={data.product_category_id || NO_CATEGORY}
                                    onValueChange={(value) => setData('product_category_id', value === NO_CATEGORY ? '' : value)}
                                >
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder={t('Select Product Category')} />
                                    </SelectTrigger>
                                    <SelectContent id="product_category_id" name="product_category_id">
                                        <SelectItem value={NO_CATEGORY}>{t('No category')}</SelectItem>
                                        {product_categories.map((category) => (
                                            <SelectItem key={category.id} value={category.id}>
                                                {category.product_categories_name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.product_category_id} className="mt-2" />
                            </div>
                            <TaxRateField value={data.tax_rate} onChange={(v) => setData('tax_rate', v)} error={errors.tax_rate} inherit={t('Same as category (standard rate %s)')} />
                            <TrackStockField data={data} setData={setData} errors={errors} products={products} selfId={product.id} />
                        </div>
                        <PrimaryButton disabled={processing}>{t('Update')}</PrimaryButton>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
