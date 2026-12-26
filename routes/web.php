<?php

use App\Http\Controllers\HomeController;
use App\Http\Controllers\LandingController;
use App\Http\Controllers\LanguageController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\InventoryController;
use App\Http\Controllers\SupplierController;
use App\Http\Controllers\TaxReportController;
use App\Http\Controllers\ProductCategoryController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\SaleController;
use App\Http\Controllers\DocumentVersionController;
use App\Http\Controllers\InvoiceController;
use App\Http\Controllers\QuotationController;
use App\Http\Controllers\PaymentProofController;
use App\Http\Controllers\SalesEventController;
use App\Http\Controllers\SettingController;
use App\Http\Controllers\SetupController;
use App\Http\Controllers\JointEventController;
use App\Http\Controllers\PreorderSessionController;
use App\Http\Controllers\PublicPreorderController;
use App\Http\Controllers\PosAppController;
use App\Http\Controllers\PosLockController;
use App\Http\Controllers\PosPreorderController;
use App\Http\Controllers\Admin\AdminAuthController;
use App\Http\Controllers\Admin\AdminCompanyController;
use App\Http\Controllers\Admin\AdminInvoiceController;
use App\Http\Controllers\Admin\AdminPricingController;
use App\Http\Controllers\Admin\AdminStoreController;
use App\Http\Controllers\Admin\AdminUserController;
use App\Http\Controllers\ChipPaymentController;
use App\Http\Controllers\PublicTableController;
use App\Http\Controllers\PosTableController;
use App\Http\Controllers\OnboardingController;
use App\Http\Controllers\DiningTableController;
use App\Http\Controllers\Company\BillingPaymentController;
use App\Http\Controllers\Company\BillingProofController;
use App\Http\Controllers\Company\CompanyController;
use App\Http\Controllers\Company\CompanyStaffController;
use App\Billing\PaymentGateway;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

// Public homepage and privacy notice; the signed-in home screen is /home.
Route::get('/', [LandingController::class, 'home'])->name('landing');
Route::get('/privacy', [LandingController::class, 'privacy'])->name('privacy');
Route::prefix('ms')->group(function () { // the same pages in Malay, for search engines and links
    Route::get('/', [LandingController::class, 'home'])->name('landing.ms');
    Route::get('/privacy', [LandingController::class, 'privacy'])->name('privacy.ms');
});
Route::put('/language', [LanguageController::class, 'update'])->middleware('throttle:30,1')->name('language.update');
Route::get('/home', HomeController::class)->middleware(['auth', 'store', 'subscribed', 'role.allowed'])->name('dashboard');


// Master admin: customer companies, their stores and subscriptions, users, pricing
Route::prefix('admin')->name('admin.')->group(function () {
    Route::middleware('guest')->group(function () {
        Route::get('/login', [AdminAuthController::class, 'create'])->name('login');
    });
    Route::middleware(['auth', 'master'])->group(function () {
        Route::post('/logout', [AdminAuthController::class, 'destroy'])->name('logout');
        Route::get('/', [AdminCompanyController::class, 'index'])->name('dashboard');
        Route::get('/companies/{company}', [AdminCompanyController::class, 'show'])->name('companies.show');
        Route::put('/companies/{company}', [AdminCompanyController::class, 'update'])->name('companies.update');
        Route::put('/companies/{company}/chip', [AdminCompanyController::class, 'updateChip'])->name('companies.chip');
        Route::post('/companies/{company}/stores', [AdminCompanyController::class, 'storeStore'])->name('companies.stores.store');
        Route::post('/companies/{company}/invoices', [AdminInvoiceController::class, 'store'])->name('companies.invoices.store');
        Route::post('/companies/{company}/renew', [AdminInvoiceController::class, 'renew'])->name('companies.renew');
        Route::post('/invoices/{invoice}/paid', [AdminInvoiceController::class, 'markPaid'])->name('invoices.paid');
        Route::post('/invoices/{invoice}/void', [AdminInvoiceController::class, 'void'])->name('invoices.void');
        Route::get('/pricing', [AdminPricingController::class, 'edit'])->name('pricing.edit');
        Route::put('/pricing', [AdminPricingController::class, 'update'])->name('pricing.update');
        Route::put('/stores/{store}', [AdminStoreController::class, 'update'])->name('stores.update');
        Route::post('/stores/{store}/enter', [AdminStoreController::class, 'enter'])->name('stores.enter');
        Route::get('/users', [AdminUserController::class, 'index'])->name('users.index');
        Route::post('/users', [AdminUserController::class, 'store'])->name('users.store');
        Route::put('/users/{user}', [AdminUserController::class, 'update'])->name('users.update');
        Route::delete('/users/{user}', [AdminUserController::class, 'destroy'])->name('users.destroy');
    });
});

// Public pre-order form (no login)
Route::get('/p/{token}', [PublicPreorderController::class, 'show'])->name('preorder.form');
Route::post('/p/{token}', [PublicPreorderController::class, 'store'])->middleware('throttle:public-form')->name('preorder.submit');
Route::get('/p/{token}/order/{order}', [PublicPreorderController::class, 'thanks'])->name('preorder.thanks');

// Order page behind the QR code on a restaurant table (no login)
Route::get('/t/{token}', [PublicTableController::class, 'show'])->name('table.show');
Route::post('/t/{token}', [PublicTableController::class, 'store'])->middleware('throttle:table-order')->name('table.order');

// Where CHIP's payment page ends; the POS itself asks CHIP whether it was paid.
Route::get('/chip/done', fn (Request $request) => view('chip-done', ['failed' => $request->boolean('failed')]))->name('chip.done');

// Subscription payment notifications from Stripe (unused with manual payments).
Route::post('/billing/webhook', fn (Request $request, PaymentGateway $gateway) => $gateway->handleWebhook($request))->name('billing.webhook');

// Company owner: stores, staff and subscription. Opens without a store, and while unpaid.
Route::middleware(['auth', 'owner'])->prefix('company')->name('company.')->group(function () {
    Route::get('/', [CompanyController::class, 'show'])->name('show');
    Route::put('/', [CompanyController::class, 'update'])->name('update');
    Route::put('/plan', [CompanyController::class, 'updatePlan'])->name('plan.update');
    Route::put('/tax', [CompanyController::class, 'updateTax'])->name('tax.update');
    Route::post('/logo', [CompanyController::class, 'uploadLogo'])->name('logo.store');
    Route::delete('/logo', [CompanyController::class, 'deleteLogo'])->name('logo.destroy');
    Route::post('/stores', [CompanyController::class, 'storeStore'])->name('stores.store');
    Route::put('/stores/{store}', [CompanyController::class, 'updateStore'])->name('stores.update');
    Route::post('/staff', [CompanyStaffController::class, 'store'])->name('staff.store');
    Route::put('/staff/{user}', [CompanyStaffController::class, 'update'])->name('staff.update');
    Route::post('/staff/{user}/code', [CompanyStaffController::class, 'renewCode'])->name('staff.code');
    Route::delete('/staff/{user}', [CompanyStaffController::class, 'destroy'])->name('staff.destroy');
    Route::post('/invoices/{invoice}/pay', [BillingPaymentController::class, 'pay'])->name('invoices.pay');
    Route::get('/billing/return', [BillingPaymentController::class, 'returned'])->name('billing.return');
    Route::delete('/billing/card', [BillingPaymentController::class, 'forgetCard'])->name('billing.card.destroy');
    Route::put('/stores/{store}/qr-ordering', [BillingPaymentController::class, 'qrOrdering'])->name('stores.qr');
    Route::post('/invoices/{invoice}/proof', [BillingProofController::class, 'store'])->name('invoices.proof.store');
});
// Transfer slip: the company owner or a master admin.
Route::get('/billing/invoices/{invoice}/proof', [BillingProofController::class, 'show'])->middleware('auth')->name('billing.invoices.proof');

// Store pages: signed in, working in one of the user's stores, and the company's subscription is active
Route::middleware(['auth', 'store', 'subscribed', 'role.allowed', 'plan.allows'])->group(function () {

    Route::get('/about', function () {return Inertia::render('About');})->name('about');

    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::put('/profile/password', [ProfileController::class, 'updatePassword'])->name('profile.password');

    //First question after sign-up: shop or restaurant?
    Route::get('/welcome', [OnboardingController::class, 'show'])->name('onboarding.show');
    Route::post('/welcome', [OnboardingController::class, 'store'])->name('onboarding.store');

    //Setup guide for new companies (opened right after sign-up)
    Route::get('/setup', [SetupController::class, 'show'])->name('setup.show');
    Route::post('/setup/category', [SetupController::class, 'storeCategory'])->name('setup.category');
    Route::post('/setup/product', [SetupController::class, 'storeProduct'])->name('setup.product');
    Route::post('/setup/complete', [SetupController::class, 'complete'])->name('setup.complete');

    //Restaurant tables and their QR codes
    Route::middleware('restaurant')->prefix('settings/tables')->name('tables.')->group(function () {
        Route::get('/', [DiningTableController::class, 'index'])->name('index');
        Route::post('/', [DiningTableController::class, 'store'])->name('store');
        Route::get('/qr-codes/pdf', [DiningTableController::class, 'qrCodes'])->name('qr');
        Route::put('/{table}', [DiningTableController::class, 'update'])->name('update');
        Route::post('/{table}/code', [DiningTableController::class, 'renewCode'])->name('code');
        Route::delete('/{table}', [DiningTableController::class, 'destroy'])->name('destroy');
    });

    //Settings
    Route::get('/settings', [SettingController::class, 'edit'])->name('settings.edit');
    Route::put('/settings', [SettingController::class, 'update'])->name('settings.update');
    Route::post('/settings/duitnow-qr', [SettingController::class, 'uploadDuitNowQr'])->name('settings.duitnow.store');
    Route::delete('/settings/duitnow-qr', [SettingController::class, 'deleteDuitNowQr'])->name('settings.duitnow.destroy');

    //Sales / POS: opens after scanning your own code
    Route::get('/pos/lock', [PosLockController::class, 'show'])->name('pos.lock');
    Route::post('/pos/unlock', [PosLockController::class, 'unlock'])->middleware('throttle:scan-code')->name('pos.unlock');
    Route::post('/pos/app', [PosAppController::class, 'open'])->name('pos.app.open'); // hands over to the POS inside the phone app
    Route::post('/pos/lock', [PosLockController::class, 'lock'])->name('pos.lock.store');
    Route::middleware('pos.unlocked')->group(function () {
        Route::get('/pos', [SaleController::class, 'pos'])->name('sales.pos');
        Route::post('/pos/checkout', [SaleController::class, 'checkout'])->name('sales.checkout');
        Route::middleware('restaurant')->group(function () {
            Route::get('/pos/tables', [PosTableController::class, 'index'])->name('pos.tables.index');
            Route::post('/pos/tables/{table}/order', [PosTableController::class, 'order'])->name('pos.tables.order');
            Route::post('/pos/table-items/{item}/serve', [PosTableController::class, 'serve'])->name('pos.tables.serve');
            Route::post('/pos/table-items/{item}/remove', [PosTableController::class, 'remove'])->name('pos.tables.remove');
        });
        Route::post('/pos/chip', [ChipPaymentController::class, 'store'])->name('pos.chip.store');
        Route::get('/pos/chip/{payment}', [ChipPaymentController::class, 'show'])->name('pos.chip.show');
        Route::post('/pos/chip/{payment}/cancel', [ChipPaymentController::class, 'cancel'])->name('pos.chip.cancel');
        Route::get('/pos/sales', [SaleController::class, 'posSales'])->name('pos.sales');
        Route::get('/pos/preorders', [PosPreorderController::class, 'search'])->name('pos.preorders.search');
        Route::get('/pos/preorders/{order}', [PosPreorderController::class, 'show'])->name('pos.preorders.show');
        Route::post('/pos/preorders/{order}/collect', [PosPreorderController::class, 'collect'])->name('pos.preorders.collect');
        // Joint events: one POS for the products of every partner store
        Route::get('/sales/events/{event}/joint-pos', [JointEventController::class, 'pos'])->name('sales.events.jointPos');
        Route::post('/sales/events/{event}/joint-checkout', [JointEventController::class, 'checkout'])->name('sales.events.jointCheckout');
    });
    Route::get('/sales', [SaleController::class, 'index'])->name('sales.index');
    Route::get('/sales/tax-report', [TaxReportController::class, 'index'])->name('sales.tax');
    Route::get('/sales/tax-report/csv', [TaxReportController::class, 'csv'])->name('sales.tax.csv');

    //Pre-orders
    Route::get('/preorders', [PreorderSessionController::class, 'index'])->name('preorders.index');
    Route::get('/preorders/create', [PreorderSessionController::class, 'create'])->name('preorders.create');
    Route::post('/preorders', [PreorderSessionController::class, 'store'])->name('preorders.store');
    Route::post('/preorders/orders/{order}/cancel', [PreorderSessionController::class, 'cancelOrder'])->name('preorders.orders.cancel');
    Route::post('/preorders/orders/{order}/restore', [PreorderSessionController::class, 'restoreOrder'])->name('preorders.orders.restore');
    Route::get('/preorders/{session}', [PreorderSessionController::class, 'show'])->name('preorders.show');
    Route::get('/preorders/{session}/edit', [PreorderSessionController::class, 'edit'])->name('preorders.edit');
    Route::put('/preorders/{session}', [PreorderSessionController::class, 'update'])->name('preorders.update');
    Route::delete('/preorders/{session}', [PreorderSessionController::class, 'destroy'])->name('preorders.destroy');
    Route::post('/preorders/{session}/toggle', [PreorderSessionController::class, 'toggle'])->name('preorders.toggle');
    Route::post('/preorders/{session}/link', [PreorderSessionController::class, 'regenerateLink'])->name('preorders.link');
    Route::get('/preorders/{session}/slips', [PreorderSessionController::class, 'slips'])->name('preorders.slips');
    Route::get('/preorders/{session}/summary', [PreorderSessionController::class, 'summaryPdf'])->name('preorders.summary');
    // Quotes & Invoices
    Route::get('/sales/quotations', [QuotationController::class, 'index'])->name('sales.quotations.index');
    Route::get('/sales/quotations/create', [QuotationController::class, 'create'])->name('sales.quotations.create');
    Route::post('/sales/quotations', [QuotationController::class, 'store'])->name('sales.quotations.store');
    Route::get('/sales/quotations/{quotation}/edit', [QuotationController::class, 'edit'])->name('sales.quotations.edit');
    Route::put('/sales/quotations/{quotation}', [QuotationController::class, 'update'])->name('sales.quotations.update');
    Route::post('/sales/quotations/{quotation}/decline', [QuotationController::class, 'toggleDeclined'])->name('sales.quotations.decline');
    Route::get('/sales/quotations/{quotation}/pdf', [QuotationController::class, 'pdf'])->name('sales.quotations.pdf');
    Route::get('/sales/invoices', [InvoiceController::class, 'index'])->name('sales.invoices.index');
    Route::get('/sales/invoices/create', [InvoiceController::class, 'create'])->name('sales.invoices.create');
    Route::post('/sales/invoices', [InvoiceController::class, 'store'])->name('sales.invoices.store');
    Route::get('/sales/invoices/{sale}/edit', [InvoiceController::class, 'edit'])->name('sales.invoices.edit');
    Route::put('/sales/invoices/{sale}', [InvoiceController::class, 'update'])->name('sales.invoices.update');
    Route::get('/sales/versions/{version}/pdf', [DocumentVersionController::class, 'pdf'])->name('sales.versions.pdf');
    Route::get('/sales/events', [SalesEventController::class, 'index'])->name('sales.events.index');
    Route::post('/sales/events', [SalesEventController::class, 'store'])->name('sales.events.store');
    Route::get('/sales/events/{event}', [SalesEventController::class, 'show'])->name('sales.events.show');
    Route::get('/sales/events/{event}/pdf', [SalesEventController::class, 'pdf'])->name('sales.events.pdf');
    Route::put('/sales/events/{event}', [SalesEventController::class, 'update'])->name('sales.events.update');
    Route::post('/sales/events/{event}/toggle', [SalesEventController::class, 'toggle'])->name('sales.events.toggle');
    Route::delete('/sales/events/{event}', [SalesEventController::class, 'destroy'])->name('sales.events.destroy');
    // Joint events: the host sells for partner stores and settles with them afterwards
    Route::post('/sales/events/{event}/partners/{partner}/settle', [JointEventController::class, 'settle'])->name('sales.events.partners.settle');
    Route::put('/sales/events/{event}/products', [JointEventController::class, 'saveProducts'])->name('sales.events.products.save');
    Route::get('/sales/joint/{joint}/receipt', [JointEventController::class, 'receipt'])->name('sales.joint.receipt');
    Route::post('/sales/joint/{joint}/proof', [JointEventController::class, 'proof'])->name('sales.joint.proof');
    Route::get('/sales/{sale}/invoice', [InvoiceController::class, 'pdf'])->name('sales.invoice');
    Route::get('/sales/{sale}/receipt/a4', [InvoiceController::class, 'receiptPdf'])->name('sales.receipt.a4');
    Route::post('/sales/{sale}/payments', [InvoiceController::class, 'addPayment'])->name('sales.payments.store');
    Route::delete('/sales/{sale}/payments/{payment}', [InvoiceController::class, 'deletePayment'])->name('sales.payments.destroy');
    Route::post('/sales/{sale}/payments/{payment}/proof', [PaymentProofController::class, 'store'])->name('sales.payments.proof.store');
    Route::get('/sales/{sale}/payments/{payment}/proof', [PaymentProofController::class, 'show'])->name('sales.payments.proof.show');
    Route::delete('/sales/{sale}/payments/{payment}/proof', [PaymentProofController::class, 'destroy'])->name('sales.payments.proof.destroy');
    Route::get('/sales/{sale}', [SaleController::class, 'show'])->name('sales.show');
    Route::get('/sales/{sale}/receipt', [SaleController::class, 'receipt'])->name('sales.receipt');
    Route::post('/sales/{sale}/void', [SaleController::class, 'void'])->middleware('throttle:scan-code')->name('sales.void');

    //Inventory
    Route::get('/inventory', [InventoryController::class, 'index'])->name('inventory.index');
    Route::get('/inventory/stock-balance', [InventoryController::class, 'stockBalance'])->name('inventory.stockBalance');
    Route::get('/inventory/stock-card', [InventoryController::class, 'stockCard'])->name('inventory.stockCard');
    Route::get('/inventory/stock-card/pdf', [InventoryController::class, 'stockCardPdf'])->name('inventory.stockCard.pdf');
    Route::get('/inventory/documents/{id}', [InventoryController::class, 'getStockDocDetails'])->name('inventory.documents.details');
    Route::get('/inventory/documents/{id}/pdf', [InventoryController::class, 'downloadGRN'])->name('inventory.documents.pdf');

    //Inventory Stock In
    Route::get('/inventory/stock-in', [InventoryController::class, 'stockInIndex'])->name('inventory.stockIn.index');
    Route::get('/inventory/stock-in/add-grn', [InventoryController::class, 'addGRN'])->name('inventory.stockIn.addGRN');
    Route::post('/inventory/stock-in/add-grn/save', [InventoryController::class, 'saveGRN'])->name('inventory.stockIn.saveGRN');
    Route::get('/inventory/stock-in/opening-stock', [InventoryController::class, 'addOpeningStock'])->name('inventory.stockIn.addOpeningStock');
    Route::post('/inventory/stock-in/opening-stock/save', [InventoryController::class, 'saveOpeningStock'])->name('inventory.stockIn.saveOpeningStock');
    Route::get('/inventory/stock-in/view/{id}/details', [InventoryController::class, 'getStockDocDetails'])->name('inventory.stockIn.details');
    Route::get('/inventory/stock-in/{id}/download-grn', [InventoryController::class, 'downloadGRN'])->name('inventory.stockIn.downloadGRN');
    Route::delete('/inventory/stock-in/{id}', [InventoryController::class, 'deleteStockDoc'])->name('inventory.stockIn.delete');

    //Inventory Stock Out
    Route::get('/inventory/stock-out', [InventoryController::class, 'stockOutIndex'])->name('inventory.stockOut.index');
    Route::get('/inventory/stock-out/create', [InventoryController::class, 'addStockOut'])->name('inventory.stockOut.create');
    Route::post('/inventory/stock-out', [InventoryController::class, 'saveStockOut'])->name('inventory.stockOut.save');
    Route::get('/inventory/stock-out/{id}/details', [InventoryController::class, 'getStockOutDetails'])->name('inventory.stockOut.details');
    Route::delete('/inventory/stock-out/{id}', [InventoryController::class, 'deleteStockOut'])->name('inventory.stockOut.delete');

    //Inventory Adjustment & Dispose
    Route::get('/inventory/adjustment', [InventoryController::class, 'adjustmentIndex'])->name('inventory.adjustment.index');
    Route::get('/inventory/adjustment/stock-count', [InventoryController::class, 'addAdjustment'])->name('inventory.adjustment.create');
    Route::post('/inventory/adjustment/stock-count', [InventoryController::class, 'saveAdjustment'])->name('inventory.adjustment.save');
    Route::get('/inventory/adjustment/dispose', [InventoryController::class, 'addDisposal'])->name('inventory.adjustment.dispose');
    Route::post('/inventory/adjustment/dispose', [InventoryController::class, 'saveDisposal'])->name('inventory.adjustment.saveDisposal');
    Route::delete('/inventory/adjustment/{id}', [InventoryController::class, 'deleteAdjustment'])->name('inventory.adjustment.delete');

    //Product
    Route::get('/product/category', [ProductCategoryController::class, 'index'])->name('productCategories.index');
    Route::post('/product/category/save', [ProductCategoryController::class, 'saveProductCategory'])->name('productCategory.saveProductCategory');
    Route::post('/product/category/update', [ProductCategoryController::class, 'updateProductCategory'])->name('productCategory.updateProductCategory');
    Route::post('/product/category/delete', [ProductCategoryController::class, 'deleteProductCategory'])->name('productCategory.deleteProductCategory');
    Route::get('/product', [ProductController::class, 'index'])->name('product.index');
    Route::post('/product', [ProductController::class, 'saveProduct'])->name('product.saveProduct');
    Route::post('/product/update', [ProductController::class, 'updateProduct'])->name('product.updateProduct');
    Route::post('/product/deactivate', [ProductController::class, 'deactivateProduct'])->name('product.deactivateProduct');
    Route::post('/product/delete', [ProductController::class, 'deleteProduct'])->name('product.deleteProduct');

    //Supplier
    Route::get('/supplier', [SupplierController::class, 'index'])->name('supplier.index');
    Route::post('/supplier', [SupplierController::class, 'saveSupplier'])->name('supplier.saveSupplier');
    Route::post('/supplier/update', [SupplierController::class, 'updateSupplier'])->name('supplier.updateSupplier');
    Route::post('/supplier/deactivate', [SupplierController::class, 'deactivateSupplier'])->name('supplier.deactivateSupplier');
    Route::post('/supplier/delete', [SupplierController::class, 'deleteSupplier'])->name('supplier.deleteSupplier');

});

require __DIR__.'/auth.php';
