<?php

use App\Http\Controllers\Api\GradeController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth.service:student,instructor,admin')->group(function (): void {
    Route::get('/grades', [GradeController::class, 'index'])->name('grades.index');
});

Route::middleware('auth.service:instructor,admin')->group(function (): void {
    Route::post('/grades', [GradeController::class, 'store'])->name('grades.store');
    Route::put('/grades/{grade}', [GradeController::class, 'update'])->name('grades.update');
    Route::delete('/grades/{grade}', [GradeController::class, 'destroy'])->name('grades.destroy');
    Route::get('/courses/{course}/grades', [GradeController::class, 'courseGrades'])->name('courses.grades.index');
    Route::put('/courses/{course}/grades', [GradeController::class, 'saveCourseGrades'])->name('courses.grades.save');
});
