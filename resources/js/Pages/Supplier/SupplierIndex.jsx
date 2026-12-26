import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import InventoryTabs from '@/Components/inventory/InventoryTabs';
import DataTable from '@/Components/DataTable';
import PrimaryButton from '@/Components/PrimaryButton';
import { Plus, FileText } from 'lucide-react';
import { usePage } from '@inertiajs/react';
import AddSupplier from './Partials/AddSupplier';
import EditSupplier from './Partials/EditSupplier';
import ViewSupplierDetail from './Partials/ViewSupplierDetail';
import DeleteSupplier from './Partials/DeleteSupplier';
import { t } from '@/lib/i18n';

export default function SupplierIndex({ suppliers }) {
    const { flash } = usePage().props;

    const columns = [
    // { Header: 'Nama', accessor: 'allottee_name' },
    // { Header: 'No. Fail / Geran', accessor: 'lot_file_num' },
        {
            Header: t('Supplier'),
            accessor: ['supplier_name', 'supplier_rob_num'],
            Cell: ({ row }) => (
                <div className="flex flex-col space-x-2 font-bold ">
                    {row.supplier_name}
                    <div className='text-sm'>{row.supplier_rob_num}</div>
                </div>
            ),
        },
        {
            Header: t('Contact Details'),
            accessor: ['supplier_phone_num', 'supplier_email', 'supplier_address'],
            Cell: ({ row }) => (
                <div className="flex flex-col ">
                    <div className='text-sm'><b>{t('Phone Number :')}</b> {row.supplier_phone_num}</div>
                    <div className='text-sm'><b>{t('E-Mail :')}</b> {row.supplier_email}</div>
                    <div className='text-sm'><b>{t('Address :')}</b> {row.supplier_address}</div>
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
        // { Header: 'No. Telefon', accessor: 'allottee_phone_num' },
        {
            Header: '',
            accessor: 'actions',
            Cell: ({ row }) => (
                <div className="flex space-x-2 justify-end">
                    <ViewSupplierDetail supplier={ row }/>
                    <EditSupplier supplier={ row }/>
                    <DeleteSupplier supplier={ row }/>
                </div>
            ),
        },
    ];

    return (
        <AuthenticatedLayout title={t('Supplier Management')}>
            <Head title={t('Supplier Management')} />

            <div className="py-2">
                <div className="mx-auto max-w-7xl sm:px-2 lg:px-2">
                    <InventoryTabs className="mx-2 mb-3 mt-4" />

                    {/* <div className="overflow-hidden sm:rounded-lg m-2 p-2 border-b-2">
                        <div className='font-bold text-2xl mb-2'>Products</div>
                        <div className=' grid grid-cols-2 md:grid-cols-4 gap-2'>
                            <Link href={route('inventory.index')}>
                                <div className='p-3 bg-white border-gray-700 rounded-lg shadow-md h-24'>
                                    Product Categories
                                </div>
                            </Link>
                            <Link href={route('inventory.index')}>
                                <div className='p-3 bg-white border-gray-700 rounded-lg shadow-md h-24'>
                                    Products List & Registration
                                </div>
                            </Link>
                            <Link href={route('inventory.index')}>
                                <div className='p-3 bg-white border-gray-700 rounded-lg shadow-md h-24'>
                                    Supplier Management
                                </div>
                            </Link>
                        </div>
                    </div> */}
                    <div className='px-4'>
                        <AddSupplier />
                        <DataTable columns={columns} data={suppliers} className='mt-2'/>
                    </div>
                    
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
