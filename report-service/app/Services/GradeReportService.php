<?php

namespace App\Services;

class GradeReportService
{
    private const GRADE_POINTS = [
        'A+' => 4.0,
        'A' => 4.0,
        'A-' => 3.75,
        'B+' => 3.5,
        'B' => 3.0,
        'B-' => 2.75,
        'C+' => 2.5,
        'C' => 2.0,
        'C-' => 1.75,
        'D' => 1.0,
        'F' => 0.0,
    ];

    /**
     * Normalize raw records returned by the Grades API into a consistent report schema.
     *
     * @param  array<int, mixed>  $rawRecords
     * @return array<int, array<string, mixed>>
     */
    public function normalize(array $rawRecords): array
    {
        $normalized = [];

        foreach ($rawRecords as $row) {
            if (! is_array($row)) {
                continue;
            }

            $scoreValue = $row['score'] ?? $row['numeric_grade'] ?? $row['mark'] ?? null;
            $score = is_numeric($scoreValue) ? round((float) $scoreValue, 2) : null;

            $letterValue = $row['letter_grade'] ?? $row['grade'] ?? null;
            $letter = is_string($letterValue) && trim($letterValue) !== ''
                ? strtoupper(trim($letterValue))
                : ($score !== null ? $this->scoreToLetter($score) : '');

            $creditValue = $row['credit_hours'] ?? $row['credits'] ?? null;
            $creditHours = is_numeric($creditValue) && (int) $creditValue > 0 ? (int) $creditValue : null;

            $course = is_array($row['course'] ?? null) ? $row['course'] : [];
            $student = is_array($row['student'] ?? null) ? $row['student'] : [];

            $normalized[] = [
                'id' => isset($row['id']) ? (int) $row['id'] : null,
                'student_id' => isset($row['student_id']) ? (int) $row['student_id'] : (isset($student['id']) ? (int) $student['id'] : null),
                'student_name' => (string) ($row['student_name'] ?? $student['name'] ?? ''),
                'course_id' => isset($row['course_id']) ? (int) $row['course_id'] : (isset($course['id']) ? (int) $course['id'] : null),
                'course_code' => (string) ($row['course_code'] ?? $course['code'] ?? ''),
                'course_title' => (string) ($row['course_title'] ?? $course['title'] ?? ''),
                'credit_hours' => $creditHours ?? (isset($course['credit_hours']) && is_numeric($course['credit_hours']) ? (int) $course['credit_hours'] : null),
                'semester' => (string) ($row['semester'] ?? $course['semester'] ?? ''),
                'score' => $score,
                'letter_grade' => $letter,
                'remarks' => (string) ($row['remarks'] ?? $row['comment'] ?? ''),
                'created_at' => isset($row['created_at']) ? (string) $row['created_at'] : null,
            ];
        }

        return $normalized;
    }

    /**
     * Apply report filters and role-based scoping to normalized grade records.
     *
     * @param  array<int, array<string, mixed>>  $records
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function filter(array $records, array $filters, string $role, int $userId): array
    {
        $semester = isset($filters['semester']) ? strtolower(trim((string) $filters['semester'])) : '';
        $courseCode = isset($filters['course_code']) ? strtolower(trim((string) $filters['course_code'])) : '';
        $letterGrade = isset($filters['letter_grade']) ? strtoupper(trim((string) $filters['letter_grade'])) : '';
        $studentId = isset($filters['student_id']) && ctype_digit((string) $filters['student_id'])
            ? (int) $filters['student_id']
            : null;
        $minScore = isset($filters['min_score']) && is_numeric($filters['min_score'])
            ? (float) $filters['min_score']
            : null;
        $maxScore = isset($filters['max_score']) && is_numeric($filters['max_score'])
            ? (float) $filters['max_score']
            : null;
        $search = isset($filters['search']) ? strtolower(trim((string) $filters['search'])) : '';

        // Students are strictly scoped to their own grade records regardless of query params.
        if ($role === 'student') {
            $studentId = $userId;
        }

        $filtered = array_filter($records, function (array $row) use (
            $semester,
            $courseCode,
            $letterGrade,
            $studentId,
            $minScore,
            $maxScore,
            $search
        ): bool {
            if ($studentId !== null && $row['student_id'] !== $studentId) {
                return false;
            }

            if ($semester !== '' && strtolower((string) $row['semester']) !== $semester) {
                return false;
            }

            if ($courseCode !== '' && strtolower((string) $row['course_code']) !== $courseCode) {
                return false;
            }

            if ($letterGrade !== '' && strtoupper((string) $row['letter_grade']) !== $letterGrade) {
                return false;
            }

            if ($minScore !== null && ($row['score'] === null || (float) $row['score'] < $minScore)) {
                return false;
            }

            if ($maxScore !== null && ($row['score'] === null || (float) $row['score'] > $maxScore)) {
                return false;
            }

            if ($search !== '') {
                $haystack = strtolower(implode(' ', [
                    (string) $row['student_name'],
                    (string) $row['course_code'],
                    (string) $row['course_title'],
                    (string) $row['semester'],
                    (string) $row['letter_grade'],
                    (string) $row['remarks'],
                ]));

                if (! str_contains($haystack, $search)) {
                    return false;
                }
            }

            return true;
        });

        usort($filtered, function (array $a, array $b): int {
            return [$b['semester'], $a['course_code'], $a['student_id']]
                <=> [$a['semester'], $b['course_code'], $b['student_id']];
        });

        return array_values($filtered);
    }

    /**
     * Build aggregate summary statistics for a filtered list of grade records.
     *
     * @param  array<int, array<string, mixed>>  $records
     * @return array<string, mixed>
     */
    public function summarize(array $records): array
    {
        $scores = [];
        $distribution = [];
        $passCount = 0;
        $failCount = 0;
        $weightedPoints = 0.0;
        $totalWeight = 0.0;

        foreach ($records as $row) {
            $letter = (string) ($row['letter_grade'] ?? '');
            $score = $row['score'];

            if ($score !== null) {
                $numeric = (float) $score;
                $scores[] = $numeric;
            }

            if ($letter !== '') {
                $distribution[$letter] = ($distribution[$letter] ?? 0) + 1;

                if ($letter === 'F') {
                    $failCount++;
                } else {
                    $passCount++;
                }

                if (isset(self::GRADE_POINTS[$letter])) {
                    $weight = ($row['credit_hours'] !== null && (int) $row['credit_hours'] > 0)
                        ? (float) $row['credit_hours']
                        : 1.0;
                    $weightedPoints += self::GRADE_POINTS[$letter] * $weight;
                    $totalWeight += $weight;
                }
            } elseif ($score !== null) {
                if ((float) $score >= 50.0) {
                    $passCount++;
                } else {
                    $failCount++;
                }
            }
        }

        ksort($distribution);
        $gradedCount = $passCount + $failCount;

        return [
            'total_records' => count($records),
            'average_score' => $scores !== [] ? round(array_sum($scores) / count($scores), 2) : null,
            'highest_score' => $scores !== [] ? round(max($scores), 2) : null,
            'lowest_score' => $scores !== [] ? round(min($scores), 2) : null,
            'pass_count' => $passCount,
            'fail_count' => $failCount,
            'pass_rate' => $gradedCount > 0 ? round(($passCount / $gradedCount) * 100, 2) : null,
            'gpa' => $totalWeight > 0 ? round($weightedPoints / $totalWeight, 2) : null,
            'letter_distribution' => (object) $distribution,
        ];
    }

    /**
     * Build the full report payload consumed by JSON, PDF, XLSX, and CSV responses.
     *
     * @param  array<int, mixed>  $rawRecords
     * @param  array<string, mixed>  $filters
     * @return array{filters: array<string, mixed>, summary: array<string, mixed>, records: array<int, array<string, mixed>>, generated_at: string}
     */
    public function build(array $rawRecords, array $filters, string $role, int $userId): array
    {
        $appliedFilters = array_filter([
            'semester' => $filters['semester'] ?? null,
            'course_code' => $filters['course_code'] ?? null,
            'student_id' => $role === 'student' ? $userId : ($filters['student_id'] ?? null),
            'letter_grade' => isset($filters['letter_grade']) ? strtoupper(trim((string) $filters['letter_grade'])) : null,
            'min_score' => $filters['min_score'] ?? null,
            'max_score' => $filters['max_score'] ?? null,
            'search' => $filters['search'] ?? null,
        ], fn (mixed $value): bool => $value !== null && trim((string) $value) !== '');

        $normalized = $this->normalize($rawRecords);
        $records = $this->filter($normalized, $filters, $role, $userId);

        return [
            'filters' => (object) $appliedFilters,
            'summary' => $this->summarize($records),
            'records' => $records,
            'generated_at' => gmdate('c'),
        ];
    }

    public function scoreToLetter(float $score): string
    {
        return match (true) {
            $score >= 90 => 'A+',
            $score >= 85 => 'A',
            $score >= 80 => 'A-',
            $score >= 75 => 'B+',
            $score >= 70 => 'B',
            $score >= 65 => 'B-',
            $score >= 60 => 'C+',
            $score >= 55 => 'C',
            $score >= 50 => 'C-',
            $score >= 45 => 'D',
            default => 'F',
        };
    }
}
