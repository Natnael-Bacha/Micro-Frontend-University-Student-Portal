<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Enrollment;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class EnrollmentApiTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_students_can_enroll_and_a_notification_is_sent(): void
    {
        $course = Course::factory()->create(['code' => 'CS101']);
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
            $this->serviceUrl('notification', '/api/notify') => Http::response(['message' => 'Queued.'], 202),
        ]);

        $this->withToken('test-token')->postJson('/api/courses/'.$course->id.'/enroll')
            ->assertCreated()
            ->assertJsonFragment(['course_id' => $course->id, 'student_id' => 42]);

        $this->assertDatabaseHas('enrollments', ['course_id' => $course->id, 'student_id' => 42]);

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('notification', '/api/notify')
            && $request['type'] === 'course_enrolled'
            && $request['recipient_id'] === 42
            && $request['course_code'] === 'CS101');
    }

    public function test_notification_failure_is_ignored(): void
    {
        $course = Course::factory()->create();
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
            $this->serviceUrl('notification', '/api/notify') => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->postJson('/api/courses/'.$course->id.'/enroll')
            ->assertCreated();

        $this->assertDatabaseHas('enrollments', ['course_id' => $course->id, 'student_id' => 42]);
    }

    public function test_duplicate_enrollment_is_rejected_without_another_notification(): void
    {
        $course = Course::factory()->create();
        Enrollment::factory()->create(['course_id' => $course->id, 'student_id' => 42]);
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $this->withToken('test-token')->postJson('/api/courses/'.$course->id.'/enroll')
            ->assertUnprocessable()
            ->assertJson(['message' => 'You are already enrolled in this course.']);

        $this->assertDatabaseCount('enrollments', 1);

        Http::assertNotSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('notification', '/api/notify'));
    }

    public function test_instructors_cannot_enroll(): void
    {
        $course = Course::factory()->create();
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 55),
        ]);

        $this->withToken('test-token')->postJson('/api/courses/'.$course->id.'/enroll')
            ->assertForbidden();

        $this->assertDatabaseCount('enrollments', 0);
    }

    public function test_students_only_see_their_own_enrollments(): void
    {
        $myCourse = Course::factory()->create(['code' => 'CS101']);
        $otherCourse = Course::factory()->create(['code' => 'CS999']);
        Enrollment::factory()->create(['course_id' => $myCourse->id, 'student_id' => 42]);
        Enrollment::factory()->create(['course_id' => $otherCourse->id, 'student_id' => 43]);
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $this->withToken('test-token')->getJson('/api/my-courses')
            ->assertOk()
            ->assertJsonFragment(['code' => 'CS101'])
            ->assertJsonMissing(['code' => 'CS999'])
            ->assertHeader('X-User-Role', 'student');
    }

    public function test_instructors_cannot_view_my_courses(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 55),
        ]);

        $this->withToken('test-token')->getJson('/api/my-courses')
            ->assertForbidden();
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
