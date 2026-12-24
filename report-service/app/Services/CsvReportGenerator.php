<?php

namespace App\Services;

class CsvReportGenerator
{
    /**
     * @param  array{filters: object|array<string, mixed>, summary: array<string, mixed>, records: array<int, array<string, mixed>>, generated_at: string}  $report
     */
    public function generate(array $report): string
    {
        $handle = fopen('php://temp', 'r+');
        if ($handle === false) {
            return '';
        }

        // UTF-8 BOM so Excel opens non-ASCII student/course names cleanly.
        fwrite($handle, "\xEF\xBB\xBF");

        fputcsv($handle, [
            'Student ID',
            'Student Name',
            'Course Code',
            'Course Title',
            'Semester',
            'Credit Hours',
            'Score',
            'Letter Grade',
            'Remarks',
        ]);

        foreach ($report['records'] as $row) {
            fputcsv($handle, [
                $row['student_id'] ?? '',
                $this->safeCsv((string) ($row['student_name'] ?? '')),
                $this->safeCsv((string) ($row['course_code'] ?? '')),
                $this->safeCsv((string) ($row['course_title'] ?? '')),
                $this->safeCsv((string) ($row['semester'] ?? '')),
                $row['credit_hours'] ?? '',
                $row['score'] !== null ? number_format((float) $row['score'], 2, '.', '') : '',
                $this->safeCsv((string) ($row['letter_grade'] ?? '')),
                $this->safeCsv((string) ($row['remarks'] ?? '')),
            ]);
        }

        rewind($handle);
        $csv = (string) stream_get_contents($handle);
        fclose($handle);

        return $csv;
    }

    private function safeCsv(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }
}
