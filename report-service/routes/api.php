<?php

use App\Http\Controllers\Api\ReportController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth.service:student,instructor,admin')->group(function (): void {
    Route::get('/reports/grades', [ReportController::class, 'grades'])->name('reports.grades');
    Route::get('/reports/grades/export', [ReportController::class, 'export'])->name('reports.grades.export');
});
