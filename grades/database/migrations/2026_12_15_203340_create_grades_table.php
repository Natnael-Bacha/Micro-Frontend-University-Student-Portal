<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('grades', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('course_id');
            $table->string('course_code', 20);
            $table->string('course_title');
            $table->string('semester', 50);
            $table->unsignedBigInteger('student_id');
            $table->decimal('score', 5, 2);
            $table->unsignedBigInteger('graded_by');
            $table->timestamps();

            $table->unique(['course_id', 'student_id']);
            $table->index('student_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('grades');
    }
};
