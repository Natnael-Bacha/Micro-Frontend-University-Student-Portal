<?php

namespace Database\Seeders;

use App\Models\Course;
use Illuminate\Database\Seeder;

class CourseSeeder extends Seeder
{
    public function run(): void
    {
        $courses = [
            [
                'code' => 'CS101',
                'title' => 'Introduction to Computing',
                'description' => 'Foundations of programming, algorithms, and computing systems.',
                'credit_hours' => 4,
                'semester' => '2026-1',
                'instructor_id' => 101,
            ],
            [
                'code' => 'CS201',
                'title' => 'Data Structures',
                'description' => 'Linear and non-linear data structures with algorithmic analysis.',
                'credit_hours' => 4,
                'semester' => '2026-1',
                'instructor_id' => 102,
            ],
            [
                'code' => 'CS230',
                'title' => 'Database Systems',
                'description' => 'Relational models, structured query language, and database design.',
                'credit_hours' => 3,
                'semester' => '2026-2',
                'instructor_id' => 103,
            ],
            [
                'code' => 'CS310',
                'title' => 'Software Architecture',
                'description' => 'Component design, integration patterns, and distributed systems.',
                'credit_hours' => 3,
                'semester' => '2026-2',
                'instructor_id' => 104,
            ],
        ];

        foreach ($courses as $course) {
            Course::query()->updateOrCreate(['code' => $course['code']], $course);
        }
    }
}
