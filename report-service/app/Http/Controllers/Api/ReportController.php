<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\CsvReportGenerator;
use App\Services\GradeReportService;
use App\Services\PdfReportGenerator;
use App\Services\XlsxReportGenerator;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Http;

class ReportController extends Controller
{
    public function grades(Request $request, GradeReportService $reports): JsonResponse
    {
        $fetched = $this->fetchGrades($request);

        if ($fetched instanceof JsonResponse) {
            return $fetched;
        }

        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        $report = $reports->build($fetched, $this->extractFilters($request), $role, $userId);

        return response()->json($report);
    }

    public function export(
        Request $request,
        GradeReportService $reports,
        PdfReportGenerator $pdfGenerator,
        XlsxReportGenerator $xlsxGenerator,
        CsvReportGenerator $csvGenerator,
    ): Response|JsonResponse {
        $format = strtolower(trim((string) $request->query('format', 'pdf')));

        if (! in_array($format, ['pdf', 'xlsx', 'excel', 'csv'], true)) {
            return response()->json([
                'message' => 'Unsupported export format. Use pdf, xlsx, excel, or csv.',
                'errors' => [
                    'format' => ['The selected format is invalid. Allowed values: pdf, xlsx, excel, csv.'],
                ],
            ], 422);
        }

        $fetched = $this->fetchGrades($request);

        if ($fetched instanceof JsonResponse) {
            return $fetched;
        }

        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        $report = $reports->build($fetched, $this->extractFilters($request), $role, $userId);
        $dateStamp = gmdate('Y-m-d');

        if ($format === 'pdf') {
            return response($pdfGenerator->generate($report), 200, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => "attachment; filename=\"grade-report-{$dateStamp}.pdf\"",
                'Cache-Control' => 'no-store',
            ]);
        }

        if ($format === 'csv') {
            return response($csvGenerator->generate($report), 200, [
                'Content-Type' => 'text/csv; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"grade-report-{$dateStamp}.csv\"",
                'Cache-Control' => 'no-store',
            ]);
        }

        return response($xlsxGenerator->generate($report), 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => "attachment; filename=\"grade-report-{$dateStamp}.xlsx\"",
            'Cache-Control' => 'no-store',
        ]);
    }

    /**
     * @return array<int, mixed>|JsonResponse
     */
    private function fetchGrades(Request $request): array|JsonResponse
    {
        $token = (string) $request->bearerToken();
        $gradesUrl = rtrim((string) config('services.grades.url', 'http://localhost:8002'), '/').'/api/grades';

        try {
            $response = Http::connectTimeout(3)
                ->timeout(8)
                ->withToken($token)
                ->acceptJson()
                ->get($gradesUrl);
        } catch (ConnectionException) {
            return response()->json(['message' => 'Grades service is unavailable.'], 503);
        }

        if ($response->status() === 401 || $response->status() === 403) {
            return response()->json([
                'message' => (string) ($response->json('message') ?? 'Access denied by Grades service.'),
            ], $response->status());
        }

        if (! $response->successful()) {
            return response()->json(['message' => 'Unable to retrieve grades from Grades service.'], 502);
        }

        $payload = $response->json();

        if (! is_array($payload)) {
            return [];
        }

        // Support both unwrapped JSON arrays ([...]) and Laravel resource envelopes ({"data": [...]}).
        if (array_key_exists('data', $payload) && is_array($payload['data'])) {
            return array_values($payload['data']);
        }

        return array_values($payload);
    }

    /**
     * @return array<string, mixed>
     */
    private function extractFilters(Request $request): array
    {
        return $request->only([
            'semester',
            'course_code',
            'student_id',
            'letter_grade',
            'min_score',
            'max_score',
            'search',
        ]);
    }
}
