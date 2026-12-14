<?php

namespace Database\Factories;

use App\Models\Course;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Course>
 */
class CourseFactory extends Factory
{
    public function definition(): array
    {
        return [
            'code' => Str::upper(fake()->unique()->bothify('CS??-###')),
            'title' => fake()->sentence(3),
            'description' => fake()->paragraph(),
            'credit_hours' => fake()->numberBetween(1, 6),
            'semester' => '2026-1',
            'instructor_id' => fake()->numberBetween(1, 100),
        ];
    }
}
