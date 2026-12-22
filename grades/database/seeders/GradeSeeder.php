<?php

namespace Database\Seeders;

use App\Models\Grade;
use Illuminate\Database\Seeder;

class GradeSeeder extends Seeder
{
    public function run(): void
    {
        Grade::query()->whereNotIn('assessment', Grade::assessmentNames())->delete();

        $grades = [
            ['course_id' => 1, 'course_code' => 'CS101', 'course_title' => 'Introduction to Computing', 'semester' => '2026-1', 'student_id' => 2, 'assessment' => 'Mid Exam', 'score' => 18, 'max_score' => 20, 'graded_by' => 101],
            ['course_id' => 1, 'course_code' => 'CS101', 'course_title' => 'Introduction to Computing', 'semester' => '2026-1', 'student_id' => 2, 'assessment' => 'Quiz', 'score' => 9, 'max_score' => 10, 'graded_by' => 101],
            ['course_id' => 1, 'course_code' => 'CS101', 'course_title' => 'Introduction to Computing', 'semester' => '2026-1', 'student_id' => 2, 'assessment' => 'Project', 'score' => 17, 'max_score' => 20, 'graded_by' => 101],
            ['course_id' => 1, 'course_code' => 'CS101', 'course_title' => 'Introduction to Computing', 'semester' => '2026-1', 'student_id' => 2, 'assessment' => 'Final Exam', 'score' => 44, 'max_score' => 50, 'graded_by' => 101],
            ['course_id' => 1, 'course_code' => 'CS101', 'course_title' => 'Introduction to Computing', 'semester' => '2026-1', 'student_id' => 3, 'assessment' => 'Mid Exam', 'score' => 14, 'max_score' => 20, 'graded_by' => 101],
            ['course_id' => 1, 'course_code' => 'CS101', 'course_title' => 'Introduction to Computing', 'semester' => '2026-1', 'student_id' => 3, 'assessment' => 'Quiz', 'score' => 7, 'max_score' => 10, 'graded_by' => 101],
            ['course_id' => 1, 'course_code' => 'CS101', 'course_title' => 'Introduction to Computing', 'semester' => '2026-1', 'student_id' => 3, 'assessment' => 'Project', 'score' => 15, 'max_score' => 20, 'graded_by' => 101],
            ['course_id' => 2, 'course_code' => 'CS201', 'course_title' => 'Data Structures', 'semester' => '2026-1', 'student_id' => 2, 'assessment' => 'Final Exam', 'score' => 41, 'max_score' => 50, 'graded_by' => 102],
            ['course_id' => 2, 'course_code' => 'CS201', 'course_title' => 'Data Structures', 'semester' => '2026-1', 'student_id' => 4, 'assessment' => 'Final Exam', 'score' => 27, 'max_score' => 50, 'graded_by' => 102],
        ];

        foreach ($grades as $grade) {
            Grade::query()->updateOrCreate(
                [
                    'course_id' => $grade['course_id'],
                    'student_id' => $grade['student_id'],
                    'assessment' => $grade['assessment'],
                ],
                $grade,
            );
        }
    }
}
