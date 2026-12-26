import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import InventoryTabs from '@/Components/inventory/InventoryTabs';
import DataTable from '@/Components/DataTable';
import PrimaryButton from '@/Components/PrimaryButton';
import { Plus, FileText } from 'lucide-react';
import { usePage } from '@inertiajs/react';
import AddProduct from './Partials/AddProduct';
import EditProduct from './Partials/EditProduct';
import DeleteProduct from './Partials/DeleteProduct';
import ViewProductDetail from './Partials/ViewProductDetail';
import AddProductCategories from './Partials/AddProductCategories';
import EditProductCategories from './Partials/EditProductCategories';
import DeleteProductCategories from './Partials/DeleteProductCategories';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/Components/ui/tabs"
import { t } from '@/lib/i18n'

export default function ProductIndex({ products , product_categories , suppliers, productLimit = null}) {
    const activeCount = products.filter((p) => Number(p.is_active) === 1).length;
    const full = productLimit !== null && activeCount >= productLimit;
    const { flash } = usePage().props;

        // Function to sort categories hierarchically
    const getSortedCategories = () => {
        if (!product_categories || product_categories.length === 0) {
            return [];
        }

        // Filter only level 1 and 2 categories
        const validCategories = product_categories.filter((category) =>
            category.product_categories_sub_level == 1 || 
            category.product_categories_sub_level == 2
        );

        // Separate parents (level 1) and children (level 2)
        const parents = validCategories.filter(cat => cat.product_categories_sub_level == 1);
        const children = validCategories.filter(cat => cat.product_categories_sub_level == 2);

        // Build sorted hierarchical list
        const sortedCategories = [];

        // First, add all parents sorted by name
        parents
            .sort((a, b) => a.product_categories_name.localeCompare(b.product_categories_name))
            .forEach(parent => {
                // Add parent
                sortedCategories.push(parent);
                
                // Add children of this parent, sorted by name
                children
                    .filter(child => child.product_categories_parent_uuid === parent.uuid)
                    .sort((a, b) => a.product_categories_name.localeCompare(b.product_categories_name))
                    .forEach(child => {
                        sortedCategories.push(child);
                    });
            });

        // Add orphaned level 2 categories (those without a valid parent)
        const orphanedChildren = children.filter(child => 
            !parents.some(parent => parent.uuid === child.product_categories_parent_uuid)
        );
        orphanedChildren
            .sort((a, b) => a.product_categories_name.localeCompare(b.product_categories_name))
            .forEach(child => {
                sortedCategories.push(child);
            });

        return sortedCategories;
    };

    const ProductCategoriescolumns = [
    // { Header: 'Nama', accessor: 'allottee_name' },
    // { Header: 'No. Fail / Geran', accessor: 'lot_file_num' },
        {
            Header: t('Product Categories'),
            accessor: ['product_categories_name'],
            Cell: ({ row }) => (
                <div className="flex flex-col space-x-2 font-bold ">
                    {row.product_categories_name}
                </div>
            ),
        },

        // { Header: 'No. Telefon', accessor: 'allottee_phone_num' },
        {
            Header: '',
            accessor: 'actions',
            Cell: ({ row }) => (
                <div className="flex space-x-2 justify-end">
                    <EditProductCategories product_category={row} product_categories={product_categories} />
                    <DeleteProductCategories product_category={row} />
                </div>
            ),
        },
    ];

    // Helper function to get supplier name by ID
    const getSupplierName = (supplierId) => {
        const supplier = suppliers?.find(s => s.id === supplierId);
        return supplier ? supplier.supplier_name : t('Supplier not defined');
    };

    const columns = [
    // { Header: 'Nama', accessor: 'allottee_name' },
    // { Header: 'No. Fail / Geran', accessor: 'lot_file_num' },
        {
            Header: t('Product Name'),
            accessor: ['product_name'],
            Cell: ({ row }) => (
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-xs font-semibold text-muted-foreground">
                        {row.product_img_address
                            ? <img src={row.product_img_address} alt="" className="h-full w-full object-cover" loading="lazy" />
                            : row.product_name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex flex-col">
                        <div className='font-bold'>{row.product_name}</div>
                        <div>{row.product_num_of_measure} {t(row.product_unit)}</div>
                    </div>
                </div>
            ),
        },
        {
            Header: t('Code'),
            accessor: ['product_supplier_id', 'product_category_id'],
            Cell: ({ row }) => (
                <div className="flex flex-col">
                    <div className='font-base'>
                        {row.product_code}
                    </div>
                    {row.product_sku_code && <div>{t('SKU  : {{product_sku_code}}', { product_sku_code: row.product_sku_code })}</div> }
                </div>
            ),
        },  
        {
            Header: t('Status'),
            accessor: [''],
            Cell: ({ row }) => (
                <div className="flex flex-col space-x-2">
                    {row.is_active === 1 ? (
                        <div className='text-sm bg-primary px-2 py-0.5 rounded-md font-medium text-primary-foreground text-center'>{t('Active')}</div>
                    ) : (
                        <div className='text-sm border px-2 py-0.5 rounded-md text-muted-foreground font-medium text-center'>{t('Inactive')}</div>
                    )}
                </div>
            ),
        },
        {
            Header: '',
            accessor: 'actions',
            Cell: ({ row }) => (
                <div className="flex space-x-2 justify-end">
                    <ViewProductDetail product={ row } suppliers={ suppliers } product_categories={ product_categories }/>
                    <EditProduct product={row} product_categories={product_categories} products={products} />
                    <DeleteProduct product={row} />
                </div>
                
            ),
        },
    ];

    return (
        <AuthenticatedLayout title={t('Product')}>
            <Head title={t('Product')} />

            <div className="py-2">
                <div className="mx-auto max-w-7xl sm:px-2 lg:px-2">
                    <InventoryTabs className="mx-2 mb-3 mt-4" />
                    <Tabs defaultValue="product" className="w-full px-2">
                        <TabsList>
                            <TabsTrigger value="product">{t('Product')}</TabsTrigger>
                            <TabsTrigger value="productCategories">{t('Product Categories')}</TabsTrigger>
                        </TabsList>
                        <TabsContent value="product">
                            <div className='flex flex-wrap items-center gap-3 py-2'>
                                {!full && <AddProduct product_categories={product_categories} suppliers={suppliers} products={products} />}
                                {productLimit !== null && (
                                    <p className="text-sm text-muted-foreground">
                                        {t('{{activeCount}} of {{productLimit}} products used. {{full}}', { activeCount, productLimit, full: full ? t('Deactivate or delete one to add another.') : '' })}
                                    </p>
                                )}
                            </div>
                              
                            <DataTable columns={columns} data={products} />
                        </TabsContent>
                        <TabsContent value="productCategories">
                            <div className='py-2'>
                                    <AddProductCategories product_categories={product_categories} />                   
                            </div>
                            <DataTable columns={ProductCategoriescolumns} data={product_categories} />
                        </TabsContent>
                    </Tabs>

                </div>
            </div>
        </AuthenticatedLayout>
    );
}
