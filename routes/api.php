<?php

use App\Http\Controllers\Auth\AppSignInController;
use App\Http\Controllers\ChipPaymentController;
use App\Http\Controllers\InvoiceController;
use App\Http\Controllers\LanguageController;
use App\Http\Controllers\PaymentProofController;
use App\Http\Controllers\PosAppController;
use App\Http\Controllers\PosPreorderController;
use App\Http\Controllers\PosTableController;
use App\Http\Controllers\SaleController;
use Illuminate\Support\Facades\Route;

// Login screen of the phone app.
Route::post('/app/login', [AppSignInController::class, 'login'])->middleware('throttle:login')->name('api.app.login');

// CHIP tells us a DuitNow QR was paid. Signed by CHIP, no login.
Route::post('/chip/callback/{payment}', [ChipPaymentController::class, 'callback'])->whereUuid('payment')->name('api.chip.callback');

// The POS inside the phone app (resources/js/pos-app). Signed in per device: see PosDevice.
Route::middleware('pos.device')->prefix('pos')->name('api.pos.')->group(function () {
    Route::delete('/session', [PosAppController::class, 'close'])->name('close');
    Route::put('/language', [LanguageController::class, 'update'])->name('language');
    Route::post('/website-ticket', [AppSignInController::class, 'newTicket'])->name('ticket');

    Route::middleware(['subscribed', 'plan.allows'])->group(function () {
        Route::get('/data', [PosAppController::class, 'data'])->name('data');
        Route::get('/duitnow-qr', [PosAppController::class, 'duitnowQr'])->name('duitnow');
        Route::post('/sales', [PosAppController::class, 'sale'])->name('sale');
        Route::get('/sales', [SaleController::class, 'posSales'])->name('sales');
        Route::post('/sales/{sale}/void', [PosAppController::class, 'void'])->middleware('throttle:scan-code')->name('void');
        Route::get('/sales/{sale}/receipt', [SaleController::class, 'receipt'])->name('receipt');
        Route::get('/sales/{sale}/receipt/a4', [InvoiceController::class, 'receiptPdf'])->name('receipt.a4');
        Route::get('/sales/{sale}/invoice', [InvoiceController::class, 'pdf'])->name('invoice');
        Route::post('/sales/{sale}/payments/{payment}/proof', [PaymentProofController::class, 'store'])->name('proof');
        Route::middleware('pos.unlocked')->group(function () {
            Route::middleware('restaurant')->group(function () {
                Route::get('/tables', [PosTableController::class, 'index'])->name('tables.index');
                Route::post('/tables/{table}/order', [PosTableController::class, 'order'])->name('tables.order');
                Route::post('/table-items/{item}/serve', [PosTableController::class, 'serve'])->name('tables.serve');
                Route::post('/table-items/{item}/remove', [PosTableController::class, 'remove'])->name('tables.remove');
            });
            Route::post('/chip', [ChipPaymentController::class, 'store'])->name('chip.store');
            Route::get('/chip/{payment}', [ChipPaymentController::class, 'show'])->name('chip.show');
            Route::post('/chip/{payment}/cancel', [ChipPaymentController::class, 'cancel'])->name('chip.cancel');
        });
        Route::get('/preorders', [PosPreorderController::class, 'search'])->name('preorders.search');
        Route::get('/preorders/{order}', [PosPreorderController::class, 'show'])->name('preorders.show');
        Route::post('/preorders/{order}/collect', [PosPreorderController::class, 'collect'])->middleware('pos.unlocked')->name('preorders.collect');
    });
});
