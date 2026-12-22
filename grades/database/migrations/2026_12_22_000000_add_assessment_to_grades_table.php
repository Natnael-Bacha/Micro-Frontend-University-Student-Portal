<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('grades', function (Blueprint $table): void {
            $table->string('assessment', 100)->default('Final Exam')->after('student_id');
            $table->decimal('max_score', 6, 2)->default(100)->after('score');
        });

        Schema::table('grades', function (Blueprint $table): void {
            $table->dropUnique(['course_id', 'student_id']);
            $table->unique(['course_id', 'student_id', 'assessment']);
        });
    }

    public function down(): void
    {
        Schema::table('grades', function (Blueprint $table): void {
            $table->dropUnique(['course_id', 'student_id', 'assessment']);
            $table->unique(['course_id', 'student_id']);
        });

        Schema::table('grades', function (Blueprint $table): void {
            $table->dropColumn(['assessment', 'max_score']);
        });
    }
};
