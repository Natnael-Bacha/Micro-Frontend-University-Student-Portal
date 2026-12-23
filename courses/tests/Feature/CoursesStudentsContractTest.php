<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Enrollment;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CoursesStudentsContractTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_courses_students_response_matches_the_shared_contract(): void
    {
        $contract = $this->contract();
        $course = Course::factory()->create(['instructor_id' => 101]);

        foreach ($contract['data'] as $student) {
            Enrollment::factory()->create([
                'course_id' => $course->id,
                'student_id' => $student['id'],
            ]);
        }

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 101),
            $this->serviceUrl('auth', '/api/users/lookup*') => Http::response([
                'users' => $contract['data'],
            ]),
        ]);

        $fields = array_keys($contract['data'][0]);

        $this->withToken('test-token')
            ->getJson('/api/courses/'.$course->id.'/students')
            ->assertOk()
            ->assertJsonStructure(['data' => ['*' => $fields]])
            ->assertExactJson($contract);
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

    private function serviceUrl(string $service, string $path): string
    {
        return rtrim(config('services.'.$service.'.url'), '/').$path;
    }
}
