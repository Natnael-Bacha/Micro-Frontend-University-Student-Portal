<?php

use App\Http\Controllers\Api\PaymentController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth.service:student,admin')->group(function (): void {
    Route::get('/payments/summary', [PaymentController::class, 'summary'])->name('payments.summary');
    Route::get('/payments', [PaymentController::class, 'index'])->name('payments.index');
    Route::get('/payments/{payment}', [PaymentController::class, 'show'])->name('payments.show');
});

Route::middleware('auth.service:student')->group(function (): void {
    Route::post('/payments', [PaymentController::class, 'store'])->name('payments.store');
});
