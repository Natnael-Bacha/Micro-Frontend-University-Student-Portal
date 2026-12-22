<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Enrollment;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CourseStudentsApiTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_the_course_instructor_gets_enrolled_students_with_names_and_emails(): void
    {
        $course = Course::factory()->create(['instructor_id' => 101]);
        Enrollment::factory()->create(['course_id' => $course->id, 'student_id' => 42]);
        Enrollment::factory()->create(['course_id' => $course->id, 'student_id' => 43]);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 101),
            $this->serviceUrl('auth', '/api/users/lookup*') => Http::response([
                'users' => [
                    ['id' => 43, 'name' => 'Sara Bekele', 'email' => 'sara@example.com'],
                    ['id' => 42, 'name' => 'Dawit Alemu', 'email' => 'dawit@example.com'],
                ],
            ]),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.$course->id.'/students')
            ->assertOk()
            ->assertExactJson([
                'data' => [
                    ['id' => 42, 'name' => 'Dawit Alemu', 'email' => 'dawit@example.com'],
                    ['id' => 43, 'name' => 'Sara Bekele', 'email' => 'sara@example.com'],
                ],
            ]);

        Http::assertSent(fn (Request $request): bool => str_starts_with($request->url(), $this->serviceUrl('auth', '/api/users/lookup'))
            && $request->header('Authorization') === ['Bearer test-token']
            && $this->queryParams($request) === ['ids' => '42,43']);
    }

    public function test_admins_can_view_students_of_any_course(): void
    {
        $course = Course::factory()->create(['instructor_id' => 101]);
        Enrollment::factory()->create(['course_id' => $course->id, 'student_id' => 42]);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('admin', 1),
            $this->serviceUrl('auth', '/api/users/lookup*') => Http::response([
                'users' => [
                    ['id' => 42, 'name' => 'Dawit Alemu', 'email' => 'dawit@example.com'],
                ],
            ]),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.$course->id.'/students')
            ->assertOk()
            ->assertJsonFragment(['id' => 42, 'name' => 'Dawit Alemu', 'email' => 'dawit@example.com']);
    }

    public function test_instructors_cannot_view_students_of_courses_they_do_not_teach(): void
    {
        $course = Course::factory()->create(['instructor_id' => 101]);
        Enrollment::factory()->create(['course_id' => $course->id, 'student_id' => 42]);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 202),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.$course->id.'/students')
            ->assertForbidden()
            ->assertJson(['message' => 'You can only view students of courses you teach.']);

        Http::assertNotSent(fn (Request $request): bool => str_contains($request->url(), '/api/users/lookup'));
    }

    public function test_students_cannot_view_course_students(): void
    {
        $course = Course::factory()->create(['instructor_id' => 101]);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.$course->id.'/students')
            ->assertForbidden();
    }

    public function test_guests_cannot_view_course_students(): void
    {
        $course = Course::factory()->create(['instructor_id' => 101]);
        Http::preventStrayRequests();

        $this->getJson('/api/courses/'.$course->id.'/students')
            ->assertUnauthorized();
    }

    public function test_a_course_without_enrollments_skips_the_auth_lookup(): void
    {
        $course = Course::factory()->create(['instructor_id' => 101]);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 101),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.$course->id.'/students')
            ->assertOk()
            ->assertExactJson(['data' => []]);

        Http::assertNotSent(fn (Request $request): bool => str_contains($request->url(), '/api/users/lookup'));
    }

    public function test_missing_users_fall_back_to_a_placeholder_name(): void
    {
        $course = Course::factory()->create(['instructor_id' => 101]);
        Enrollment::factory()->create(['course_id' => $course->id, 'student_id' => 42]);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 101),
            $this->serviceUrl('auth', '/api/users/lookup*') => Http::response(['users' => []]),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.$course->id.'/students')
            ->assertOk()
            ->assertExactJson([
                'data' => [
                    ['id' => 42, 'name' => 'Student #42', 'email' => null],
                ],
            ]);
    }

    public function test_an_auth_lookup_outage_is_reported(): void
    {
        $course = Course::factory()->create(['instructor_id' => 101]);
        Enrollment::factory()->create(['course_id' => $course->id, 'student_id' => 42]);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 101),
            $this->serviceUrl('auth', '/api/users/lookup*') => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.$course->id.'/students')
            ->assertStatus(503)
            ->assertJson(['message' => 'Auth service is unavailable.']);
    }

    /**
     * @return array<string, string>
     */
    private function queryParams(Request $request): array
    {
        parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);

        return $query;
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
