<?php

use App\Http\Controllers\Auth\AppSignInController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Auth\GoogleAuthController;
use App\Http\Controllers\Auth\PasswordResetController;
use App\Http\Controllers\Auth\RegisterCompanyController;
use App\Http\Controllers\Auth\StoreSessionController;
use Illuminate\Support\Facades\Route;

// The phone app's window arrives signed in (AppSignInController).
Route::post('app/enter', [AppSignInController::class, 'enter'])->middleware('throttle:login')->name('app.enter');

// Company owners and staff: email + password. New customers sign up (company + first store).
// Google sign-in is only for master admins (/admin/login).
Route::middleware('guest')->group(function () {
    Route::get('login', [AuthenticatedSessionController::class, 'create'])->name('login');
    Route::post('login', [AuthenticatedSessionController::class, 'store'])->middleware('throttle:login')->name('login.store');
    Route::get('register', [RegisterCompanyController::class, 'create'])->name('register');
    Route::post('register', [RegisterCompanyController::class, 'store'])->middleware('throttle:sign-up')->name('register.store');

    Route::get('forgot-password', [PasswordResetController::class, 'create'])->name('password.request');
    Route::post('forgot-password', [PasswordResetController::class, 'store'])->middleware('throttle:login')->name('password.email');
    Route::get('reset-password/{token}', [PasswordResetController::class, 'edit'])->name('password.reset');
    Route::post('reset-password', [PasswordResetController::class, 'update'])->middleware('throttle:login')->name('password.store');

    Route::get('auth/google', [GoogleAuthController::class, 'redirect'])
        ->middleware('throttle:google-login')->name('auth.google');
    Route::get('auth/google/callback', [GoogleAuthController::class, 'callback'])
        ->middleware('throttle:google-login')->name('auth.google.callback');
});

Route::middleware('auth')->group(function () {
    Route::post('logout', [AuthenticatedSessionController::class, 'destroy'])->name('logout');
    Route::get('choose-store', [StoreSessionController::class, 'create'])->name('store.choose');
    Route::post('choose-store', [StoreSessionController::class, 'store'])->name('store.select');
});
