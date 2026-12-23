<?php

namespace Tests\Feature;

use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CoursesStudentsContractTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const COURSE_ID = 7;

    private const INSTRUCTOR_ID = 55;

    public function test_saving_grades_uses_the_courses_students_contract_response(): void
    {
        $contract = $this->contract();
        $students = $contract['data'];

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            $this->serviceUrl('courses', '/api/courses/'.self::COURSE_ID) => Http::response($this->course()),
            $this->serviceUrl('courses', '/api/courses/'.self::COURSE_ID.'/students') => Http::response($contract),
            $this->serviceUrl('notification', '/api/notify') => Http::response(['message' => 'Queued.'], 202),
        ]);

        $payloadStudents = [];
        $scores = [];

        foreach ($students as $index => $student) {
            $score = 10 + $index;
            $scores[$student['id']] = $score;
            $payloadStudents[] = [
                'student_id' => $student['id'],
                'mid_exam' => $score,
                'quiz' => null,
                'project' => null,
                'final_exam' => null,
            ];
        }

        $this->withToken('test-token')
            ->putJson('/api/courses/'.self::COURSE_ID.'/grades', [
                'students' => $payloadStudents,
            ])
            ->assertOk()
            ->assertJsonCount(count($students));

        foreach ($students as $student) {
            $this->assertDatabaseHas('grades', [
                'course_id' => self::COURSE_ID,
                'student_id' => $student['id'],
                'assessment' => 'Mid Exam',
                'score' => $scores[$student['id']],
                'max_score' => 20,
                'graded_by' => self::INSTRUCTOR_ID,
            ]);
        }
    }

    /**
     * @return array{data: list<array{id: int, name: string, email: string}>}
     */
    private function contract(): array
    {
        $path = base_path('../contracts/courses-students.json');

        $this->assertFileExists($path);

        return json_decode((string) file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
    }

    private function authResponse(string $role, int $id): PromiseInterface
    {
        return Http::response([
            'user' => ['id' => $id, 'name' => 'Test User', 'email' => 'user@example.com', 'role' => $role],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function course(): array
    {
        return [
            'id' => self::COURSE_ID,
            'code' => 'CS350',
            'title' => 'Web Systems',
            'semester' => '2026-2',
            'instructor_id' => self::INSTRUCTOR_ID,
        ];
    }

    private function serviceUrl(string $service, string $path): string
    {
        return rtrim(config('services.'.$service.'.url'), '/').$path;
    }
}
