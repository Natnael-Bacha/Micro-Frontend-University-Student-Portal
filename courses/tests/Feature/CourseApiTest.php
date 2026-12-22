<?php

namespace Tests\Feature;

use App\Models\Course;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class CourseApiTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_requests_without_a_token_are_rejected(): void
    {
        Http::preventStrayRequests();

        $this->getJson('/api/courses')
            ->assertUnauthorized()
            ->assertJson(['message' => 'Unauthenticated.']);

        Http::assertNothingSent();
    }

    public function test_an_invalid_token_is_rejected(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => Http::response(['message' => 'Unauthenticated.'], 401),
        ]);

        $this->withToken('bad-token')->getJson('/api/courses')
            ->assertUnauthorized()
            ->assertJson(['message' => 'Unauthenticated.']);
    }

    public function test_auth_service_outage_is_reported(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->getJson('/api/courses')
            ->assertStatus(503)
            ->assertJson(['message' => 'Auth service is unavailable.']);
    }

    #[TestWith(['student'])]
    #[TestWith(['instructor'])]
    #[TestWith(['admin'])]
    public function test_logged_in_users_can_list_courses(string $role): void
    {
        $course = Course::factory()->create(['code' => 'CS101', 'title' => 'Introduction to Computing']);

        $this->fakeAuth($role);

        $this->withToken('test-token')->getJson('/api/courses')
            ->assertOk()
            ->assertJsonFragment(['code' => 'CS101', 'title' => 'Introduction to Computing'])
            ->assertHeader('X-User-Role', $role);

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('auth', '/api/me')
            && $request->header('Authorization') === ['Bearer test-token']);
    }

    public function test_logged_in_users_can_view_one_course(): void
    {
        $course = Course::factory()->create(['code' => 'CS201']);

        $this->fakeAuth('student');

        $this->withToken('test-token')->getJson('/api/courses/'.$course->id)
            ->assertOk()
            ->assertJsonFragment(['code' => 'CS201']);
    }

    public function test_showing_a_missing_course_returns_not_found(): void
    {
        $this->fakeAuth('student');

        $this->withToken('test-token')->getJson('/api/courses/999')
            ->assertNotFound();
    }

    #[TestWith(['instructor'])]
    #[TestWith(['admin'])]
    public function test_instructors_and_admins_can_create_courses(string $role): void
    {
        $this->fakeAuth($role, 55);

        $this->withToken('test-token')->postJson('/api/courses', $this->coursePayload())
            ->assertCreated()
            ->assertJsonFragment(['code' => 'CS350', 'instructor_id' => 55]);

        $this->assertDatabaseHas('courses', ['code' => 'CS350', 'title' => 'Web Systems']);
    }

    #[TestWith(['student'])]
    public function test_students_cannot_create_courses(string $role): void
    {
        $this->fakeAuth($role);

        $this->withToken('test-token')->postJson('/api/courses', $this->coursePayload())
            ->assertForbidden()
            ->assertJson(['message' => 'Forbidden.']);

        $this->assertDatabaseCount('courses', 0);
    }

    public function test_creating_a_course_validates_every_required_field(): void
    {
        $this->fakeAuth('instructor');

        $this->withToken('test-token')->postJson('/api/courses', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code', 'title', 'description', 'credit_hours', 'semester', 'instructor_id']);

        $this->assertDatabaseCount('courses', 0);
    }

    public function test_course_codes_must_be_unique(): void
    {
        Course::factory()->create(['code' => 'CS101']);
        $this->fakeAuth('instructor');

        $this->withToken('test-token')->postJson('/api/courses', $this->coursePayload(['code' => 'CS101']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('code');
    }

    public function test_instructors_can_update_courses(): void
    {
        $course = Course::factory()->create(['code' => 'CS101']);
        $this->fakeAuth('instructor');

        $this->withToken('test-token')->putJson('/api/courses/'.$course->id, $this->coursePayload([
            'code' => 'CS101',
            'title' => 'Updated title',
        ]))
            ->assertOk()
            ->assertJsonFragment(['code' => 'CS101', 'title' => 'Updated title']);

        $this->assertDatabaseHas('courses', ['id' => $course->id, 'title' => 'Updated title']);
    }

    public function test_students_cannot_update_courses(): void
    {
        $course = Course::factory()->create(['code' => 'CS101']);
        $this->fakeAuth('student');

        $this->withToken('test-token')->putJson('/api/courses/'.$course->id, $this->coursePayload())
            ->assertForbidden();

        $this->assertDatabaseHas('courses', ['id' => $course->id, 'code' => 'CS101']);
    }

    public function test_instructors_can_delete_courses(): void
    {
        $course = Course::factory()->create();
        $this->fakeAuth('admin');

        $this->withToken('test-token')->deleteJson('/api/courses/'.$course->id)
            ->assertOk()
            ->assertJson(['message' => 'Course deleted successfully.']);

        $this->assertDatabaseMissing('courses', ['id' => $course->id]);
    }

    public function test_students_cannot_delete_courses(): void
    {
        $course = Course::factory()->create();
        $this->fakeAuth('student');

        $this->withToken('test-token')->deleteJson('/api/courses/'.$course->id)
            ->assertForbidden();

        $this->assertDatabaseHas('courses', ['id' => $course->id]);
    }

    public function test_cors_allows_the_shell_origin(): void
    {
        $this->withHeaders([
            'Origin' => 'http://localhost:3000',
            'Access-Control-Request-Method' => 'GET',
        ])->optionsJson('/api/courses')
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
    }

    private function fakeAuth(string $role, int $id = 1): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => Http::response([
                'user' => ['id' => $id, 'name' => 'Test User', 'email' => 'user@example.com', 'role' => $role],
            ]),
        ]);
    }

    private function coursePayload(array $overrides = []): array
    {
        return array_merge([
            'code' => 'CS350',
            'title' => 'Web Systems',
            'description' => 'Component-based web application design.',
            'credit_hours' => 3,
            'semester' => '2026-2',
            'instructor_id' => 55,
        ], $overrides);
    }

    private function serviceUrl(string $service, string $path): string
    {
        return rtrim(config('services.'.$service.'.url'), '/').$path;
    }
}
