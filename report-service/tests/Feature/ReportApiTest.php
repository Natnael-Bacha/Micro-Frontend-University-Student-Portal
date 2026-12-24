<?php

namespace Tests\Feature;

use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ReportApiTest extends TestCase
{
    public function test_instructor_can_fetch_filtered_grade_report_and_summary(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 55),
            $this->serviceUrl('grades', '/api/grades') => Http::response($this->sampleGrades()),
        ]);

        $this->withToken('test-token')->getJson('/api/reports/grades?semester=2026-1&course_code=SWEG5107')
            ->assertOk()
            ->assertJsonPath('summary.total_records', 2)
            ->assertJsonPath('summary.average_score', 80)
            ->assertJsonPath('summary.highest_score', 90)
            ->assertJsonPath('summary.lowest_score', 70)
            ->assertJsonPath('summary.pass_count', 2)
            ->assertJsonPath('summary.fail_count', 0)
            ->assertJsonPath('summary.pass_rate', 100)
            ->assertJsonPath('summary.letter_distribution.A+', 1)
            ->assertJsonPath('summary.letter_distribution.B', 1)
            ->assertHeader('X-User-Role', 'instructor');
    }

    public function test_student_is_scoped_to_own_grades_even_if_querying_another_student(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
            $this->serviceUrl('grades', '/api/grades') => Http::response($this->sampleGrades()),
        ]);

        $this->withToken('test-token')->getJson('/api/reports/grades?student_id=99')
            ->assertOk()
            ->assertJsonPath('summary.total_records', 2)
            ->assertJsonPath('records.0.student_id', 42)
            ->assertJsonPath('records.1.student_id', 42);
    }

    public function test_empty_report_serializes_objects_properly(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('admin', 1),
            $this->serviceUrl('grades', '/api/grades') => Http::response([]),
        ]);

        $response = $this->withToken('test-token')->getJson('/api/reports/grades')
            ->assertOk()
            ->assertJsonPath('summary.total_records', 0)
            ->assertJsonPath('summary.average_score', null)
            ->assertJsonPath('summary.gpa', null);

        $this->assertStringContainsString('"letter_distribution":{}', $response->getContent());
        $this->assertStringContainsString('"filters":{}', $response->getContent());
    }

    public function test_handles_wrapped_data_envelope_from_grades_service(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('admin', 1),
            $this->serviceUrl('grades', '/api/grades') => Http::response(['data' => $this->sampleGrades()]),
        ]);

        $this->withToken('test-token')->getJson('/api/reports/grades')
            ->assertOk()
            ->assertJsonPath('summary.total_records', 3);
    }

    public function test_pdf_export_returns_valid_pdf_document(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 55),
            $this->serviceUrl('grades', '/api/grades') => Http::response($this->sampleGrades()),
        ]);

        $response = $this->withToken('test-token')->get('/api/reports/grades/export?format=pdf&semester=2026-1');

        $response->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');

        $content = $response->getContent();
        $this->assertStringStartsWith('%PDF-1.4', $content);
        $this->assertStringContainsString('xref', $content);
        $this->assertStringEndsWith("%%EOF\n", $content);
    }

    public function test_excel_export_returns_valid_xlsx_archive(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 55),
            $this->serviceUrl('grades', '/api/grades') => Http::response($this->sampleGrades()),
        ]);

        $response = $this->withToken('test-token')->get('/api/reports/grades/export?format=xlsx');

        $response->assertOk()
            ->assertHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $this->assertStringStartsWith("PK\x03\x04", $response->getContent());

        $this->withToken('test-token')->get('/api/reports/grades/export?format=excel')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }

    public function test_csv_export_returns_csv_content(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 55),
            $this->serviceUrl('grades', '/api/grades') => Http::response($this->sampleGrades()),
        ]);

        $response = $this->withToken('test-token')->get('/api/reports/grades/export?format=csv');

        $response->assertOk();
        $this->assertStringContainsString('text/csv', (string) $response->headers->get('Content-Type'));
        $this->assertStringContainsString('SWEG5107', $response->getContent());
    }

    public function test_unsupported_export_format_returns_validation_error(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 55),
        ]);

        $this->withToken('test-token')->getJson('/api/reports/grades/export?format=docx')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['format']);
    }

    public function test_grades_service_outage_returns_service_unavailable(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 55),
            $this->serviceUrl('grades', '/api/grades') => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->getJson('/api/reports/grades')
            ->assertStatus(503)
            ->assertJson(['message' => 'Grades service is unavailable.']);
    }

    public function test_missing_token_returns_unauthorized(): void
    {
        $this->getJson('/api/reports/grades')->assertUnauthorized();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function sampleGrades(): array
    {
        return [
            [
                'id' => 1,
                'student_id' => 42,
                'student_name' => 'Abebe Kebede',
                'course_id' => 7,
                'course_code' => 'SWEG5107',
                'course_title' => 'Software Component Design',
                'credit_hours' => 3,
                'semester' => '2026-1',
                'score' => 90,
                'letter_grade' => 'A+',
                'remarks' => 'Excellent',
            ],
            [
                'id' => 2,
                'student_id' => 99,
                'student_name' => 'Sara Tesfaye',
                'course_id' => 7,
                'course_code' => 'SWEG5107',
                'course_title' => 'Software Component Design',
                'credit_hours' => 3,
                'semester' => '2026-1',
                'score' => 70,
                'letter_grade' => 'B',
                'remarks' => 'Good',
            ],
            [
                'id' => 3,
                'student_id' => 42,
                'student_name' => 'Abebe Kebede',
                'course_id' => 8,
                'course_code' => 'CS301',
                'course_title' => 'Operating Systems',
                'credit_hours' => 4,
                'semester' => '2025-2',
                'score' => 40,
                'letter_grade' => 'F',
                'remarks' => 'Needs retake',
            ],
        ];
    }

    private function authResponse(string $role, int $id): PromiseInterface
    {
        return Http::response([
            'user' => [
                'id' => $id,
                'name' => 'Test User',
                'email' => 'user@example.com',
                'role' => $role,
            ],
        ]);
    }

    private function serviceUrl(string $service, string $path): string
    {
        return rtrim((string) config('services.'.$service.'.url'), '/').$path;
    }
}
