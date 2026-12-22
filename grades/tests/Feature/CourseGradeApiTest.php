<?php

namespace Tests\Feature;

use App\Models\Grade;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class CourseGradeApiTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const COURSE_ID = 7;

    private const INSTRUCTOR_ID = 55;

    public function test_the_course_instructor_lists_grades_for_a_course_with_an_assessment_filter(): void
    {
        $midterm = Grade::factory()->create([
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Mid Exam',
            'score' => 18,
            'max_score' => 20,
        ]);
        Grade::factory()->create([
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Final Exam',
            'score' => 44,
            'max_score' => 50,
        ]);
        Grade::factory()->create(['course_id' => 8]);

        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.self::COURSE_ID.'/grades')
            ->assertOk()
            ->assertJsonCount(2);

        $this->withToken('test-token')->getJson('/api/courses/'.self::COURSE_ID.'/grades?assessment=Mid%20Exam')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $midterm->id)
            ->assertJsonPath('0.assessment', 'Mid Exam')
            ->assertJsonPath('0.max_score', 20)
            ->assertJsonPath('0.letter_grade', 'A+');
    }

    public function test_admins_can_list_grades_for_any_course(): void
    {
        Grade::factory()->create(['course_id' => self::COURSE_ID, 'assessment' => 'Quiz', 'max_score' => 10, 'score' => 8]);

        $this->fakeServices([
            'auth' => $this->authResponse('admin', 1),
            'course' => Http::response($this->course()),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.self::COURSE_ID.'/grades')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.assessment', 'Quiz');
    }

    public function test_instructors_cannot_list_grades_of_courses_they_do_not_teach(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', 56),
            'course' => Http::response($this->course()),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.self::COURSE_ID.'/grades')
            ->assertForbidden()
            ->assertJsonPath('message', 'You can only grade courses you teach.');
    }

    public function test_listing_grades_for_a_missing_course_returns_not_found(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response(['message' => 'Not found.'], 404),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.self::COURSE_ID.'/grades')
            ->assertNotFound();
    }

    public function test_students_cannot_access_course_grade_endpoints(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('student', 42),
        ]);

        $this->withToken('test-token')->getJson('/api/courses/'.self::COURSE_ID.'/grades')
            ->assertForbidden();

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload())
            ->assertForbidden();
    }

    public function test_the_course_instructor_saves_scores_for_every_assessment_and_notifies_students(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
            'students' => $this->studentsResponse([42, 43]),
            'notification' => Http::response(['message' => 'Queued.'], 202),
        ]);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload([
            'students' => [
                ['student_id' => 42, 'mid_exam' => 18, 'quiz' => 9, 'project' => 17, 'final_exam' => 44.5],
                ['student_id' => 43, 'mid_exam' => 10, 'quiz' => null, 'project' => null, 'final_exam' => null],
            ],
        ]))
            ->assertOk()
            ->assertJsonCount(5)
            ->assertJsonFragment(['student_id' => 42, 'assessment' => 'Mid Exam', 'score' => 18, 'max_score' => 20])
            ->assertJsonFragment(['student_id' => 42, 'assessment' => 'Quiz', 'score' => 9, 'max_score' => 10])
            ->assertJsonFragment(['student_id' => 42, 'assessment' => 'Project', 'score' => 17, 'max_score' => 20])
            ->assertJsonFragment(['student_id' => 42, 'assessment' => 'Final Exam', 'score' => 44.5, 'max_score' => 50])
            ->assertJsonFragment(['student_id' => 43, 'assessment' => 'Mid Exam', 'score' => 10, 'max_score' => 20]);

        $this->assertDatabaseHas('grades', [
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Final Exam',
            'score' => 44.5,
            'max_score' => 50,
            'course_code' => 'CS350',
            'course_title' => 'Web Systems',
            'semester' => '2026-2',
            'graded_by' => self::INSTRUCTOR_ID,
        ]);

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('courses', '/api/courses/'.self::COURSE_ID.'/students')
            && $request->header('Authorization') === ['Bearer test-token']);

        foreach ([42, 43] as $studentId) {
            Http::assertSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('notification', '/api/notify')
                && $request['type'] === 'grade_posted'
                && $request['recipient_id'] === $studentId
                && $request['course_code'] === 'CS350');
        }
    }

    public function test_saving_again_updates_changed_scores_clears_blank_scores_and_skips_unchanged_ones(): void
    {
        $existing = Grade::factory()->create([
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Mid Exam',
            'score' => 12,
            'max_score' => 20,
        ]);
        $cleared = Grade::factory()->create([
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Quiz',
            'score' => 8,
            'max_score' => 10,
        ]);
        $final = Grade::factory()->create([
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Final Exam',
            'score' => 40,
            'max_score' => 50,
        ]);
        $unchanged = Grade::factory()->create([
            'course_id' => self::COURSE_ID,
            'student_id' => 43,
            'assessment' => 'Mid Exam',
            'score' => 15,
            'max_score' => 20,
        ]);

        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
            'students' => $this->studentsResponse([42, 43]),
            'notification' => Http::response(['message' => 'Queued.'], 202),
        ]);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload([
            'students' => [
                ['student_id' => 42, 'mid_exam' => 18, 'quiz' => null, 'project' => null, 'final_exam' => 40],
                ['student_id' => 43, 'mid_exam' => 15, 'quiz' => null, 'project' => null, 'final_exam' => null],
            ],
        ]))
            ->assertOk()
            ->assertJsonCount(3)
            ->assertJsonFragment(['student_id' => 42, 'assessment' => 'Mid Exam', 'score' => 18])
            ->assertJsonFragment(['student_id' => 42, 'assessment' => 'Final Exam', 'score' => 40])
            ->assertJsonFragment(['student_id' => 43, 'assessment' => 'Mid Exam', 'score' => 15]);

        $this->assertDatabaseMissing('grades', ['id' => $cleared->id]);
        $this->assertDatabaseHas('grades', ['id' => $existing->id, 'score' => 18]);
        $this->assertDatabaseHas('grades', ['id' => $final->id, 'score' => 40]);
        $this->assertDatabaseHas('grades', ['id' => $unchanged->id, 'score' => 15]);

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('notification', '/api/notify')
            && $request['type'] === 'grade_updated'
            && $request['recipient_id'] === 42
            && $request['message'] === 'Your grade for Web Systems (Mid Exam) has been updated.');

        Http::assertNotSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('notification', '/api/notify')
            && $request['recipient_id'] === 43);
    }

    public function test_a_grade_is_saved_when_the_notification_service_is_down(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('admin', 1),
            'course' => Http::response($this->course()),
            'students' => $this->studentsResponse([42]),
            'notification' => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload([
            'students' => [
                ['student_id' => 42, 'mid_exam' => null, 'quiz' => null, 'project' => null, 'final_exam' => 44],
            ],
        ]))
            ->assertOk()
            ->assertJsonPath('0.score', 44);

        $this->assertDatabaseHas('grades', ['course_id' => self::COURSE_ID, 'student_id' => 42, 'assessment' => 'Final Exam', 'score' => 44]);
    }

    #[TestWith(['mid_exam', 20.5])]
    #[TestWith(['quiz', 10.5])]
    #[TestWith(['project', 20.5])]
    #[TestWith(['final_exam', 50.5])]
    public function test_each_assessment_score_is_limited_to_its_maximum(string $assessment, float $score): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
            'students' => $this->studentsResponse([42]),
        ]);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload([
            'students' => [
                ['student_id' => 42, 'mid_exam' => null, 'quiz' => null, 'project' => null, 'final_exam' => null, $assessment => $score],
            ],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('students.0.'.$assessment);

        $this->assertDatabaseCount('grades', 0);
    }

    public function test_negative_scores_are_rejected(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
            'students' => $this->studentsResponse([42]),
        ]);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload([
            'students' => [
                ['student_id' => 42, 'mid_exam' => -1, 'quiz' => null, 'project' => null, 'final_exam' => null],
            ],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('students.0.mid_exam');

        $this->assertDatabaseCount('grades', 0);
    }

    public function test_bulk_saving_validates_required_fields_and_duplicate_students(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
            'students' => $this->studentsResponse([42, 43]),
        ]);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['students']);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload([
            'students' => [],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('students');

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload([
            'students' => [
                ['student_id' => 42, 'mid_exam' => 10, 'quiz' => null, 'project' => null, 'final_exam' => null],
                ['student_id' => 42, 'mid_exam' => 12, 'quiz' => null, 'project' => null, 'final_exam' => null],
            ],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('students.0.student_id');

        $this->assertDatabaseCount('grades', 0);
    }

    public function test_only_enrolled_students_can_be_graded(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
            'students' => $this->studentsResponse([42]),
        ]);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload([
            'students' => [
                ['student_id' => 42, 'mid_exam' => 10, 'quiz' => null, 'project' => null, 'final_exam' => null],
                ['student_id' => 99, 'mid_exam' => 12, 'quiz' => null, 'project' => null, 'final_exam' => null],
            ],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['students' => 'One or more students are not enrolled in this course.']);

        $this->assertDatabaseCount('grades', 0);
    }

    public function test_instructors_cannot_save_grades_for_courses_they_do_not_teach(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', 56),
            'course' => Http::response($this->course()),
        ]);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload())
            ->assertForbidden()
            ->assertJsonPath('message', 'You can only grade courses you teach.');

        $this->assertDatabaseCount('grades', 0);
    }

    public function test_a_courses_service_outage_while_loading_enrollments_is_reported(): void
    {
        $this->fakeServices([
            'auth' => $this->authResponse('instructor', self::INSTRUCTOR_ID),
            'course' => Http::response($this->course()),
            'students' => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->putJson('/api/courses/'.self::COURSE_ID.'/grades', $this->bulkPayload())
            ->assertStatus(503)
            ->assertJsonPath('message', 'Courses service is unavailable.');

        $this->assertDatabaseCount('grades', 0);
    }

    public function test_single_grade_posting_uses_predefined_assessments_and_their_maximums(): void
    {
        Grade::factory()->create([
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Mid Exam',
            'score' => 15,
            'max_score' => 20,
        ]);

        $this->fakeServices([
            'auth' => $this->authResponse('admin', 1),
            'course' => Http::response($this->course()),
            'notification' => Http::response(['message' => 'Queued.'], 202),
        ]);

        $this->withToken('test-token')->postJson('/api/grades', [
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Final Exam',
            'score' => 44,
        ])
            ->assertCreated()
            ->assertJsonPath('assessment', 'Final Exam')
            ->assertJsonPath('max_score', 50);

        $this->withToken('test-token')->postJson('/api/grades', [
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Final Exam',
            'score' => 51,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('score');

        $this->withToken('test-token')->postJson('/api/grades', [
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Homework',
            'score' => 10,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('assessment');

        $this->withToken('test-token')->postJson('/api/grades', [
            'course_id' => self::COURSE_ID,
            'student_id' => 42,
            'assessment' => 'Mid Exam',
            'score' => 10,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['student_id' => 'This student already has a grade for this course.']);

        $this->assertDatabaseCount('grades', 2);
    }

    /**
     * @param  array<string, mixed>  $responses
     */
    private function fakeServices(array $responses): void
    {
        $urls = [
            'auth' => $this->serviceUrl('auth', '/api/me'),
            'courses' => $this->serviceUrl('courses', '/api/courses'),
            'course' => $this->serviceUrl('courses', '/api/courses/'.self::COURSE_ID),
            'students' => $this->serviceUrl('courses', '/api/courses/'.self::COURSE_ID.'/students'),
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
     * @param  list<int>  $ids
     */
    private function studentsResponse(array $ids): PromiseInterface
    {
        return Http::response([
            'data' => collect($ids)
                ->map(fn (int $id): array => ['id' => $id, 'name' => 'Student '.$id, 'email' => 'student'.$id.'@example.com'])
                ->all(),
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
    private function bulkPayload(array $overrides = []): array
    {
        return array_merge([
            'students' => [
                ['student_id' => 42, 'mid_exam' => 18, 'quiz' => 9, 'project' => 17, 'final_exam' => 44],
            ],
        ], $overrides);
    }

    private function serviceUrl(string $service, string $path): string
    {
        return rtrim(config('services.'.$service.'.url'), '/').$path;
    }
}
