<?php

namespace Tests\Feature;

use App\Models\Grade;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class GradeApiTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const COURSE_ID = 7;

    private const INSTRUCTOR_ID = 55;

    private const STUDENT_ID = 42;

    public function test_requests_without_a_token_are_rejected(): void
    {
        Http::preventStrayRequests();

        $this->getJson('/api/grades')
            ->assertUnauthorized()
            ->assertJson(['message' => 'Unauthenticated.']);

        Http::assertNothingSent();
    }

    public function test_an_invalid_token_is_rejected(): void
    {
        $this->fakeServices(['auth' => Http::response(['message' => 'Unauthenticated.'], 401)]);

        $this->withToken('bad-token')->getJson('/api/grades')
            ->assertUnauthorized();
    }

    public function test_auth_service_outage_is_reported(): void
    {
        $this->fakeServices(['auth' => Http::failedConnection()]);

        $this->withToken('test-token')->getJson('/api/grades')
            ->assertStatus(503)
            ->assertJson(['message' => 'Auth service is unavailable.']);
    }

    public function test_students_only_see_their_own_grades(): void
    {
        $ownGrade = Grade::factory()->create(['student_id' => self::STUDENT_ID, 'score' => 43.75]);
        Grade::factory()->create(['student_id' => 43]);
        $this->fakeServices(['auth' => $this->authResponse('student', self::STUDENT_ID)]);

        $this->withToken('test-token')->getJson('/api/grades')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $ownGrade->id)
            ->assertJsonPath('0.score', 43.75)
            ->assertJsonPath('0.letter_grade', 'A')
            ->assertHeader('X-User-Role', 'student')
            ->assertHeader('X-User-Id', (string) self::STUDENT_ID);
    }

    public function test_students_cannot_read_other_students_grades_with_the_filter(): void
    {
        Grade::factory()->create(['student_id' => 43]);
        $this->fakeServices(['auth' => $this->authResponse('student', self::STUDENT_ID)]);

        $this->withToken('test-token')->getJson('/api/grades?student_id=43')
            ->assertOk()
            ->assertJsonCount(0);
    }

    public function test_instructors_only_see_grades_of_courses_they_teach(): void
    {
        $taughtGrade = Grade::factory()->create(['course_id' => self::COURSE_ID]);
        Grade::factory()->create(['course_id' => 8]);
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'courses' => Http::response([
                $this->course(),
                $this->course(['id' => 8, 'instructor_id' => 56]),
            ]),
        ]);

        $this->withToken('test-token')->getJson('/api/grades')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $taughtGrade->id);

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('courses', '/api/courses')
            && $request->header('Authorization') === ['Bearer test-token']);
    }

    public function test_listing_grades_for_an_instructor_reports_a_courses_outage(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'courses' => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->getJson('/api/grades')
            ->assertStatus(503)
            ->assertJsonPath('message', 'Courses service is unavailable.');
    }

    #[TestWith(['course_id=7'])]
    #[TestWith(['student_id=42'])]
    #[TestWith(['semester=2026-2'])]
    public function test_admins_can_filter_all_grades(string $query): void
    {
        $match = Grade::factory()->create([
            'course_id' => self::COURSE_ID,
            'student_id' => self::STUDENT_ID,
            'semester' => '2026-2',
        ]);
        Grade::factory()->create(['course_id' => 8, 'student_id' => 43, 'semester' => '2026-1']);
        $this->fakeServices(['auth' => $this->authResponse('admin', 1)]);

        $this->withToken('test-token')->getJson('/api/grades')->assertOk()->assertJsonCount(2);

        $this->withToken('test-token')->getJson('/api/grades?'.$query)
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $match->id);
    }

    #[TestWith(['instructor', self::INSTRUCTOR_ID])]
    #[TestWith(['admin', 1])]
    public function test_the_course_instructor_and_admins_can_post_a_grade(string $role, int $userId): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse($role, $userId),
            'course' => Http::response($this->course()),
            'notification' => Http::response(['message' => 'Queued.'], 202),
        ]);

        $this->withToken('test-token')->postJson('/api/grades', $this->gradePayload())
            ->assertCreated()
            ->assertJsonFragment([
                'course_code' => 'CS350',
                'student_id' => self::STUDENT_ID,
                'score' => 45.5,
                'letter_grade' => 'A+',
            ]);

        $this->assertDatabaseHas('grades', [
            'course_id' => self::COURSE_ID,
            'course_title' => 'Web Systems',
            'semester' => '2026-2',
            'student_id' => self::STUDENT_ID,
            'score' => 45.5,
            'assessment' => 'Final Exam',
            'max_score' => 50,
            'graded_by' => $userId,
        ]);

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('notification', '/api/notify')
            && $request['type'] === 'grade_posted'
            && $request['recipient_id'] === self::STUDENT_ID
            && $request['course_code'] === 'CS350');
    }

    public function test_a_grade_is_saved_when_the_notification_service_is_down(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
            'notification' => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->postJson('/api/grades', $this->gradePayload())
            ->assertCreated();

        $this->assertDatabaseCount('grades', 1);
    }

    public function test_instructors_cannot_grade_a_course_they_do_not_teach(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', 56),
            'course' => Http::response($this->course()),
        ]);

        $this->withToken('test-token')->postJson('/api/grades', $this->gradePayload())
            ->assertForbidden()
            ->assertJsonPath('message', 'You can only grade courses you teach.');

        $this->assertDatabaseCount('grades', 0);
    }

    public function test_students_cannot_change_grades(): void
    {
        $grade = Grade::factory()->create(['student_id' => self::STUDENT_ID, 'score' => 50]);
        $this->fakeServices(['auth' => $this->authResponse('student', self::STUDENT_ID)]);

        $this->withToken('test-token')->postJson('/api/grades', $this->gradePayload())->assertForbidden();
        $this->withToken('test-token')->putJson('/api/grades/'.$grade->id, ['score' => 100])->assertForbidden();
        $this->withToken('test-token')->deleteJson('/api/grades/'.$grade->id)->assertForbidden();

        $this->assertDatabaseCount('grades', 1);
        $this->assertDatabaseHas('grades', ['id' => $grade->id, 'score' => 50]);
    }

    public function test_grading_an_unknown_course_is_rejected(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('admin', 1),
            'course' => Http::response(['message' => 'Not found.'], 404),
        ]);

        $this->withToken('test-token')->postJson('/api/grades', $this->gradePayload())
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['course_id' => 'The selected course does not exist.']);
    }

    public function test_posting_a_grade_validates_every_required_field(): void
    {
        $this->fakeServices(['auth' => $this->authResponse('admin', 1)]);

        $this->withToken('test-token')->postJson('/api/grades', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['course_id', 'student_id', 'score']);
    }

    #[TestWith([-1])]
    #[TestWith([50.5])]
    #[TestWith([80.123])]
    #[TestWith(['abc'])]
    public function test_invalid_scores_are_rejected(mixed $score): void
    {
        $this->fakeServices(['auth' => $this->authResponse('admin', 1)]);

        $this->withToken('test-token')->postJson('/api/grades', $this->gradePayload(['score' => $score]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('score');
    }

    public function test_a_student_can_only_have_one_grade_per_course(): void
    {
        Grade::factory()->create(['course_id' => self::COURSE_ID, 'student_id' => self::STUDENT_ID]);
        $this->fakeServices(['auth' => $this->authResponse('admin', 1)]);

        $this->withToken('test-token')->postJson('/api/grades', $this->gradePayload())
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['student_id' => 'This student already has a grade for this course.']);

        $this->assertDatabaseCount('grades', 1);
    }

    public function test_the_course_instructor_can_edit_a_grade_and_the_student_is_notified(): void
    {
        $grade = Grade::factory()->create([
            'course_id' => self::COURSE_ID,
            'student_id' => self::STUDENT_ID,
            'score' => 30,
        ]);
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
            'notification' => Http::response(['message' => 'Queued.'], 202),
        ]);

        $this->withToken('test-token')->putJson('/api/grades/'.$grade->id, ['score' => 36, 'student_id' => 99])
            ->assertOk()
            ->assertJsonPath('letter_grade', 'B')
            ->assertJsonPath('student_id', self::STUDENT_ID);

        $this->assertDatabaseHas('grades', [
            'id' => $grade->id,
            'score' => 36,
            'student_id' => self::STUDENT_ID,
            'graded_by' => self::INSTRUCTOR_ID,
        ]);

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('notification', '/api/notify')
            && $request['type'] === 'grade_updated'
            && $request['recipient_id'] === self::STUDENT_ID);
    }

    public function test_saving_an_unchanged_score_does_not_notify_the_student(): void
    {
        $grade = Grade::factory()->create(['score' => 30]);
        $this->fakeServices(['auth' => $this->authResponse('admin', 1)]);

        $this->withToken('test-token')->putJson('/api/grades/'.$grade->id, ['score' => 30])
            ->assertOk();

        Http::assertNotSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('notification', '/api/notify'));
    }

    public function test_instructors_cannot_edit_or_delete_grades_of_other_courses(): void
    {
        $grade = Grade::factory()->create(['course_id' => self::COURSE_ID, 'score' => 30]);
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', 56),
            'course' => Http::response($this->course()),
        ]);

        $this->withToken('test-token')->putJson('/api/grades/'.$grade->id, ['score' => 36])->assertForbidden();
        $this->withToken('test-token')->deleteJson('/api/grades/'.$grade->id)->assertForbidden();

        $this->assertDatabaseHas('grades', ['id' => $grade->id, 'score' => 30]);
    }

    public function test_the_course_instructor_can_delete_a_grade(): void
    {
        $grade = Grade::factory()->create(['course_id' => self::COURSE_ID]);
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
        ]);

        $this->withToken('test-token')->deleteJson('/api/grades/'.$grade->id)
            ->assertOk()
            ->assertJson(['message' => 'Grade deleted successfully.']);

        $this->assertDatabaseMissing('grades', ['id' => $grade->id]);
    }

    #[TestWith([100, 'A+'])]
    #[TestWith([90, 'A+'])]
    #[TestWith([89.99, 'A'])]
    #[TestWith([80, 'A-'])]
    #[TestWith([75, 'B+'])]
    #[TestWith([65, 'B-'])]
    #[TestWith([60, 'C+'])]
    #[TestWith([50, 'C'])]
    #[TestWith([45, 'C-'])]
    #[TestWith([40, 'D'])]
    #[TestWith([39.99, 'F'])]
    #[TestWith([0, 'F'])]
    public function test_the_letter_grade_follows_the_score(float $score, string $letter): void
    {
        $this->assertSame($letter, Grade::factory()->make(['score' => $score, 'max_score' => 100])->letter_grade);
    }

    public function test_cors_allows_the_shell_origin(): void
    {
        $this->withHeaders([
            'Origin' => 'http://localhost:3000',
            'Access-Control-Request-Method' => 'GET',
        ])->optionsJson('/api/grades')
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
    }

    /**
     * Only the given services answer. A call to any other service fails the test.
     *
     * @param  array<string, mixed>  $responses
     */
    private function fakeServices(array $responses): void
    {
        $urls = [
            'auth' => $this->serviceUrl('auth', '/api/me'),
            'courses' => $this->serviceUrl('courses', '/api/courses'),
            'course' => $this->serviceUrl('courses', '/api/courses/'.self::COURSE_ID),
            'notification' => $this->serviceUrl('notification', '/api/notify'),
        ];

        Http::preventStrayRequests();
        Http::fake(collect($responses)->mapWithKeys(
            fn (mixed $response, string $service): array => [$urls[$service] => $response],
        )->all());
    }

    private function authResponse(string $role, int $id): PromiseInterface
    {
        return Http::response([
            'user' => ['id' => $id, 'name' => 'Test User', 'email' => 'user@example.com', 'role' => $role],
        ]);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function course(array $overrides = []): array
    {
        return array_merge([
            'id' => self::COURSE_ID,
            'code' => 'CS350',
            'title' => 'Web Systems',
            'semester' => '2026-2',
            'instructor_id' => self::INSTRUCTOR_ID,
        ], $overrides);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function gradePayload(array $overrides = []): array
    {
        return array_merge([
            'course_id' => self::COURSE_ID,
            'student_id' => self::STUDENT_ID,
            'score' => 45.5,
        ], $overrides);
    }

    private function serviceUrl(string $service, string $path): string
    {
        return rtrim(config('services.'.$service.'.url'), '/').$path;
    }
}
