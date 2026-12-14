<?php

use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\PortalAuthController;
use App\Http\Middleware\EnsureAdminSession;
use Illuminate\Support\Facades\Route;

Route::get('/', [PortalAuthController::class, 'home'])->name('home');

Route::get('/login', [PortalAuthController::class, 'showLogin'])->name('login.show');
Route::post('/login', [PortalAuthController::class, 'login'])->name('login.store');

Route::get('/dashboard', [PortalAuthController::class, 'dashboard'])->name('dashboard');
Route::post('/logout', [PortalAuthController::class, 'logout'])->name('logout');

Route::middleware(EnsureAdminSession::class)->group(function (): void {
    Route::get('/admin/users', [AdminUserController::class, 'index'])->name('admin.users.index');
    Route::get('/admin/users/create', [AdminUserController::class, 'create'])->name('admin.users.create');
    Route::post('/admin/users', [AdminUserController::class, 'store'])->name('admin.users.store');
});
