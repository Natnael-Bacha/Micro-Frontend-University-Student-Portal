<?php

namespace Database\Factories;

use App\Models\Grade;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Grade>
 */
class GradeFactory extends Factory
{
    public function definition(): array
    {
        return [
            'course_id' => fake()->unique()->numberBetween(1, 1000),
            'course_code' => Str::upper(fake()->bothify('CS??-###')),
            'course_title' => fake()->sentence(3),
            'semester' => '2026-1',
            'student_id' => fake()->numberBetween(1, 1000),
            'assessment' => 'Final Exam',
            'score' => fake()->numberBetween(0, 50),
            'max_score' => 50,
            'graded_by' => fake()->numberBetween(1, 100),
        ];
    }
}
