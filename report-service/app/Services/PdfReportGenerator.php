<?php

namespace App\Services;

/**
 * Pure-PHP PDF 1.4 generator for landscape A4 grade reports.
 * Avoids external Composer dependencies while producing standards-compliant PDFs.
 */
class PdfReportGenerator
{
    private const PAGE_WIDTH = 841.89;

    private const PAGE_HEIGHT = 595.28;

    private const MARGIN_X = 36.0;

    private const TABLE_WIDTH = 769.89;

    private const ROW_HEIGHT = 20.0;

    private const HEADER_ROW_HEIGHT = 22.0;

    /**
     * @var array<int, array{key: string, label: string, x: float, width: float}>
     */
    private const COLUMNS = [
        ['key' => 'student_id', 'label' => 'ID', 'x' => 36.0, 'width' => 42.0],
        ['key' => 'student_name', 'label' => 'Student', 'x' => 78.0, 'width' => 140.0],
        ['key' => 'course_code', 'label' => 'Course', 'x' => 218.0, 'width' => 76.0],
        ['key' => 'course_title', 'label' => 'Title', 'x' => 294.0, 'width' => 185.0],
        ['key' => 'semester', 'label' => 'Semester', 'x' => 479.0, 'width' => 72.0],
        ['key' => 'credit_hours', 'label' => 'Cr', 'x' => 551.0, 'width' => 36.0],
        ['key' => 'score', 'label' => 'Score', 'x' => 587.0, 'width' => 58.0],
        ['key' => 'letter_grade', 'label' => 'Grade', 'x' => 645.0, 'width' => 50.0],
        ['key' => 'remarks', 'label' => 'Remarks', 'x' => 695.0, 'width' => 110.89],
    ];

    /**
     * @param  array{filters: object|array<string, mixed>, summary: array<string, mixed>, records: array<int, array<string, mixed>>, generated_at: string}  $report
     */
    public function generate(array $report): string
    {
        $records = $report['records'];
        $summary = $report['summary'];
        $filters = (array) $report['filters'];
        $generatedAt = $report['generated_at'];

        $filterParts = [];
        foreach ($filters as $key => $value) {
            $filterParts[] = ucwords(str_replace('_', ' ', (string) $key)).': '.$value;
        }
        $filterLine = $filterParts !== [] ? implode('  |  ', $filterParts) : 'Filters: None (All accessible records)';

        $firstPageRows = 18;
        $nextPageRows = 22;
        $chunks = [];

        if ($records === []) {
            $chunks[] = [];
        } else {
            $chunks[] = array_slice($records, 0, $firstPageRows);
            $offset = $firstPageRows;
            while ($offset < count($records)) {
                $chunks[] = array_slice($records, $offset, $nextPageRows);
                $offset += $nextPageRows;
            }
        }

        $totalPages = count($chunks);
        $pageStreams = [];

        foreach ($chunks as $pageIndex => $pageRecords) {
            $pageNum = $pageIndex + 1;
            $s = '';

            if ($pageIndex === 0) {
                // Header banner
                $s .= $this->rect(self::MARGIN_X, 514.0, self::TABLE_WIDTH, 52.0, 0.31, 0.27, 0.90);
                $s .= $this->text('F2', 16, 52.0, 544.0, 'AASTU University Student Portal - Grade Report', 1, 1, 1);
                $s .= $this->text('F1', 9, 52.0, 526.0, 'Generated: '.$generatedAt.'   |   '.$this->truncate($filterLine, 105), 0.92, 0.93, 1);

                // Summary bar
                $s .= $this->rect(self::MARGIN_X, 466.0, self::TABLE_WIDTH, 36.0, 0.95, 0.96, 0.98, 0.89, 0.91, 0.94);
                $summaryItems = [
                    ['Records', (string) ($summary['total_records'] ?? 0)],
                    ['Average', $summary['average_score'] !== null ? number_format((float) $summary['average_score'], 2) : '-'],
                    ['Highest', $summary['highest_score'] !== null ? number_format((float) $summary['highest_score'], 2) : '-'],
                    ['Pass Rate', $summary['pass_rate'] !== null ? number_format((float) $summary['pass_rate'], 1).'%' : '-'],
                    ['GPA (4.0)', $summary['gpa'] !== null ? number_format((float) $summary['gpa'], 2) : '-'],
                ];
                $kpiWidth = self::TABLE_WIDTH / count($summaryItems);
                foreach ($summaryItems as $i => [$label, $value]) {
                    $kx = self::MARGIN_X + ($i * $kpiWidth) + 14.0;
                    $s .= $this->text('F1', 7.5, $kx, 488.0, strtoupper($label), 0.39, 0.45, 0.55);
                    $s .= $this->text('F2', 12, $kx, 474.0, $value, 0.06, 0.09, 0.16);
                }

                $tableTopY = 448.0;
            } else {
                $s .= $this->text('F2', 11, self::MARGIN_X, 548.0, 'AASTU Grade Report (continued)', 0.06, 0.09, 0.16);
                $tableTopY = 532.0;
            }

            // Table header row
            $headerBottomY = $tableTopY - self::HEADER_ROW_HEIGHT;
            $s .= $this->rect(self::MARGIN_X, $headerBottomY, self::TABLE_WIDTH, self::HEADER_ROW_HEIGHT, 0.12, 0.16, 0.23);
            foreach (self::COLUMNS as $col) {
                $s .= $this->text('F2', 8.5, $col['x'] + 6.0, $headerBottomY + 7.0, $col['label'], 1, 1, 1);
            }

            $currentY = $headerBottomY;

            if ($pageRecords === []) {
                $currentY -= 32.0;
                $s .= $this->rect(self::MARGIN_X, $currentY, self::TABLE_WIDTH, 32.0, 1, 1, 1, 0.89, 0.91, 0.94);
                $s .= $this->text('F1', 9.5, self::MARGIN_X + 12.0, $currentY + 12.0, 'No grade records matched the selected filters.', 0.39, 0.45, 0.55);
            } else {
                foreach ($pageRecords as $rowIndex => $row) {
                    $rowBottomY = $currentY - self::ROW_HEIGHT;
                    $isEven = $rowIndex % 2 === 1;
                    $s .= $this->rect(
                        self::MARGIN_X,
                        $rowBottomY,
                        self::TABLE_WIDTH,
                        self::ROW_HEIGHT,
                        $isEven ? 0.97 : 1.0,
                        $isEven ? 0.98 : 1.0,
                        $isEven ? 0.99 : 1.0,
                        0.89,
                        0.91,
                        0.94,
                    );

                    foreach (self::COLUMNS as $col) {
                        $value = $this->formatCell($row, $col['key']);
                        $maxChars = max(4, (int) floor(($col['width'] - 10.0) / 4.5));
                        $s .= $this->text(
                            $col['key'] === 'letter_grade' ? 'F2' : 'F1',
                            8.0,
                            $col['x'] + 6.0,
                            $rowBottomY + 6.5,
                            $this->truncate($value, $maxChars),
                            0.06,
                            0.09,
                            0.16,
                        );
                    }

                    $currentY = $rowBottomY;
                }
            }

            // Footer
            $s .= $this->text('F1', 8, self::MARGIN_X, 24.0, 'Micro-Frontend University Student Portal  |  Report Service', 0.45, 0.50, 0.58);
            $s .= $this->text('F1', 8, self::PAGE_WIDTH - 96.0, 24.0, "Page {$pageNum} of {$totalPages}", 0.45, 0.50, 0.58);

            $pageStreams[] = $s;
        }

        return $this->assemblePdf($pageStreams);
    }

    /**
     * @param  array<int, string>  $pageStreams
     */
    private function assemblePdf(array $pageStreams): string
    {
        $objects = [];
        // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold
        $objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
        $objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

        $pageIds = [];
        $nextId = 5;

        foreach ($pageStreams as $stream) {
            $contentId = $nextId++;
            $pageId = $nextId++;
            $pageIds[] = $pageId;

            $length = strlen($stream);
            $objects[$contentId] = "<< /Length {$length} >>\nstream\n{$stream}\nendstream";
            $objects[$pageId] = sprintf(
                '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2F %.2F] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>',
                self::PAGE_WIDTH,
                self::PAGE_HEIGHT,
                $contentId,
            );
        }

        $kids = implode(' ', array_map(fn (int $id): string => "{$id} 0 R", $pageIds));
        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $objects[2] = sprintf('<< /Type /Pages /Kids [%s] /Count %d >>', $kids, count($pageIds));

        ksort($objects);
        $maxId = max(array_keys($objects));

        $pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $offsets = [0 => 0];

        for ($id = 1; $id <= $maxId; $id++) {
            $offsets[$id] = strlen($pdf);
            $pdf .= "{$id} 0 obj\n{$objects[$id]}\nendobj\n";
        }

        $xrefOffset = strlen($pdf);
        $pdf .= "xref\n0 ".($maxId + 1)."\n";
        $pdf .= "0000000000 65535 f \n";

        for ($id = 1; $id <= $maxId; $id++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$id]);
        }

        $pdf .= "trailer\n<< /Size ".($maxId + 1)." /Root 1 0 R >>\n";
        $pdf .= "startxref\n{$xrefOffset}\n%%EOF\n";

        return $pdf;
    }

    /**
     * @param  array<string, mixed>  $row
     */
    private function formatCell(array $row, string $key): string
    {
        $val = $row[$key] ?? null;

        if ($val === null || $val === '') {
            return '-';
        }

        if ($key === 'score') {
            return number_format((float) $val, 2);
        }

        return (string) $val;
    }

    private function rect(
        float $x,
        float $y,
        float $w,
        float $h,
        float $r,
        float $g,
        float $b,
        ?float $sr = null,
        ?float $sg = null,
        ?float $sb = null,
    ): string {
        $cmd = sprintf('%.3F %.3F %.3F rg %.2F %.2F %.2F %.2F re ', $r, $g, $b, $x, $y, $w, $h);
        if ($sr !== null && $sg !== null && $sb !== null) {
            $cmd .= sprintf("0.5 w %.3F %.3F %.3F RG B\n", $sr, $sg, $sb);
        } else {
            $cmd .= "f\n";
        }

        return $cmd;
    }

    private function text(string $font, float $size, float $x, float $y, string $value, float $r, float $g, float $b): string
    {
        return sprintf(
            "BT /%s %.2F Tf %.3F %.3F %.3F rg %.2F %.2F Td (%s) Tj ET\n",
            $font,
            $size,
            $r,
            $g,
            $b,
            $x,
            $y,
            $this->escapePdfText($value),
        );
    }

    private function escapePdfText(string $value): string
    {
        $ascii = preg_replace('/[^\x20-\x7E]/', '?', $value) ?? '';

        return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $ascii);
    }

    private function truncate(string $value, int $maxLength): string
    {
        if (strlen($value) <= $maxLength) {
            return $value;
        }

        return substr($value, 0, max(1, $maxLength - 3)).'...';
    }
}
