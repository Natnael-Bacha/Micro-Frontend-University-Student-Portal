<?php

namespace App\Services;

/**
 * Pure-PHP Office Open XML (.xlsx) generator with an embedded PKZIP writer.
 * Requires no external Composer packages or ext-zip extension.
 */
class XlsxReportGenerator
{
    /**
     * @param  array{filters: object|array<string, mixed>, summary: array<string, mixed>, records: array<int, array<string, mixed>>, generated_at: string}  $report
     */
    public function generate(array $report): string
    {
        $files = [
            '[Content_Types].xml' => $this->contentTypesXml(),
            '_rels/.rels' => $this->rootRelsXml(),
            'xl/workbook.xml' => $this->workbookXml(),
            'xl/_rels/workbook.xml.rels' => $this->workbookRelsXml(),
            'xl/styles.xml' => $this->stylesXml(),
            'xl/worksheets/sheet1.xml' => $this->worksheetXml($report),
        ];

        return $this->buildZip($files);
    }

    /**
     * @param  array{filters: object|array<string, mixed>, summary: array<string, mixed>, records: array<int, array<string, mixed>>, generated_at: string}  $report
     */
    private function worksheetXml(array $report): string
    {
        $filters = (array) $report['filters'];
        $summary = $report['summary'];
        $records = $report['records'];

        $filterParts = [];
        foreach ($filters as $key => $value) {
            $filterParts[] = ucwords(str_replace('_', ' ', (string) $key)).': '.$value;
        }
        $filterLine = $filterParts !== [] ? implode(' | ', $filterParts) : 'Filters: None (All accessible records)';

        $rows = [];
        $rows[] = $this->rowXml(1, [$this->strCell('A1', 'AASTU University Student Portal - Grade Report', 1)]);
        $rows[] = $this->rowXml(2, [$this->strCell('A2', 'Generated: '.$report['generated_at'].' | '.$filterLine, 2)]);
        $rows[] = $this->rowXml(3, []);

        $headers = ['Student ID', 'Student Name', 'Course Code', 'Course Title', 'Semester', 'Credit Hours', 'Score', 'Letter Grade', 'Remarks'];
        $headerCells = [];
        foreach ($headers as $idx => $label) {
            $headerCells[] = $this->strCell($this->colLetter($idx).'4', $label, 3);
        }
        $rows[] = $this->rowXml(4, $headerCells);

        $rowNum = 5;
        foreach ($records as $record) {
            $cells = [
                $record['student_id'] !== null ? $this->numCell("A{$rowNum}", (float) $record['student_id'], 4) : $this->strCell("A{$rowNum}", '', 4),
                $this->strCell("B{$rowNum}", (string) ($record['student_name'] ?? ''), 4),
                $this->strCell("C{$rowNum}", (string) ($record['course_code'] ?? ''), 4),
                $this->strCell("D{$rowNum}", (string) ($record['course_title'] ?? ''), 4),
                $this->strCell("E{$rowNum}", (string) ($record['semester'] ?? ''), 4),
                $record['credit_hours'] !== null ? $this->numCell("F{$rowNum}", (float) $record['credit_hours'], 4) : $this->strCell("F{$rowNum}", '', 4),
                $record['score'] !== null ? $this->numCell("G{$rowNum}", (float) $record['score'], 5) : $this->strCell("G{$rowNum}", '', 4),
                $this->strCell("H{$rowNum}", (string) ($record['letter_grade'] ?? ''), 4),
                $this->strCell("I{$rowNum}", (string) ($record['remarks'] ?? ''), 4),
            ];
            $rows[] = $this->rowXml($rowNum, $cells);
            $rowNum++;
        }

        $lastDataRow = max(4, $rowNum - 1);
        $summaryRow = $rowNum + 1;
        $rows[] = $this->rowXml($summaryRow, [
            $this->strCell("A{$summaryRow}", 'Summary', 6),
            $this->strCell("B{$summaryRow}", 'Total Records: '.($summary['total_records'] ?? 0), 6),
            $this->strCell("C{$summaryRow}", 'Pass Rate: '.($summary['pass_rate'] !== null ? number_format((float) $summary['pass_rate'], 1).'%' : '-'), 6),
            $this->strCell("F{$summaryRow}", 'Average:', 6),
            $summary['average_score'] !== null ? $this->numCell("G{$summaryRow}", (float) $summary['average_score'], 7) : $this->strCell("G{$summaryRow}", '-', 6),
            $this->strCell("H{$summaryRow}", 'GPA:', 6),
            $summary['gpa'] !== null ? $this->numCell("I{$summaryRow}", (float) $summary['gpa'], 7) : $this->strCell("I{$summaryRow}", '-', 6),
        ]);

        $widths = [12, 24, 14, 30, 12, 13, 12, 13, 24];
        $colsXml = '';
        foreach ($widths as $idx => $width) {
            $colNum = $idx + 1;
            $colsXml .= "<col min=\"{$colNum}\" max=\"{$colNum}\" width=\"{$width}\" customWidth=\"1\"/>";
        }

        $sheetData = implode('', $rows);

        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<cols>'.$colsXml.'</cols>'
            .'<sheetData>'.$sheetData.'</sheetData>'
            .'<autoFilter ref="A4:I'.$lastDataRow.'"/>'
            .'</worksheet>';
    }

    /**
     * @param  array<int, string>  $cells
     */
    private function rowXml(int $rowNum, array $cells): string
    {
        return "<row r=\"{$rowNum}\">".implode('', $cells).'</row>';
    }

    private function strCell(string $ref, string $value, int $style): string
    {
        // Guard against spreadsheet formula injection for user-controlled text.
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@'], true)) {
            $value = "'".$value;
        }

        $escaped = htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');

        return "<c r=\"{$ref}\" s=\"{$style}\" t=\"inlineStr\"><is><t xml:space=\"preserve\">{$escaped}</t></is></c>";
    }

    private function numCell(string $ref, float $value, int $style): string
    {
        return "<c r=\"{$ref}\" s=\"{$style}\"><v>{$value}</v></c>";
    }

    private function colLetter(int $index): string
    {
        return chr(65 + $index);
    }

    private function contentTypesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            .'<Default Extension="xml" ContentType="application/xml"/>'
            .'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            .'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            .'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            .'</Types>';
    }

    private function rootRelsXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            .'</Relationships>';
    }

    private function workbookXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            .'<sheets><sheet name="Grade Report" sheetId="1" r:id="rId1"/></sheets>'
            .'</workbook>';
    }

    private function workbookRelsXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            .'<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            .'</Relationships>';
    }

    private function stylesXml(): string
    {
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            .'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            .'<numFmts count="1"><numFmt numFmtId="164" formatCode="0.00"/></numFmts>'
            .'<fonts count="5">'
            .'<font><sz val="10"/><name val="Calibri"/></font>'
            .'<font><b/><sz val="15"/><color rgb="FF4F46E5"/><name val="Calibri"/></font>'
            .'<font><sz val="9"/><color rgb="FF64748B"/><name val="Calibri"/></font>'
            .'<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
            .'<font><b/><sz val="10"/><name val="Calibri"/></font>'
            .'</fonts>'
            .'<fills count="3">'
            .'<fill><patternFill patternType="none"/></fill>'
            .'<fill><patternFill patternType="gray125"/></fill>'
            .'<fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/></patternFill></fill>'
            .'</fills>'
            .'<borders count="2">'
            .'<border><left/><right/><top/><bottom/><diagonal/></border>'
            .'<border>'
            .'<left style="thin"><color rgb="FFE2E8F0"/></left>'
            .'<right style="thin"><color rgb="FFE2E8F0"/></right>'
            .'<top style="thin"><color rgb="FFE2E8F0"/></top>'
            .'<bottom style="thin"><color rgb="FFE2E8F0"/></bottom>'
            .'<diagonal/>'
            .'</border>'
            .'</borders>'
            .'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
            .'<cellXfs count="8">'
            .'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
            .'<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            .'<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            .'<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>'
            .'<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>'
            .'<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>'
            .'<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
            .'<xf numFmtId="164" fontId="4" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>'
            .'</cellXfs>'
            .'</styleSheet>';
    }

    /**
     * Minimal PKZIP writer using uncompressed STORE (method 0) so no ext-zip is required.
     *
     * @param  array<string, string>  $files
     */
    private function buildZip(array $files): string
    {
        $archive = '';
        $centralDir = '';
        $offset = 0;
        $count = 0;

        foreach ($files as $name => $content) {
            $nameLen = strlen($name);
            $size = strlen($content);
            $crc = crc32($content) & 0xFFFFFFFF;

            // Local file header
            $localHeader = pack(
                'VvvvvvVVVvv',
                0x04034B50, // signature
                20,         // version needed
                0,          // general purpose flags
                0,          // compression method (0 = STORE)
                0,          // mod time
                0,          // mod date
                $crc,
                $size,
                $size,
                $nameLen,
                0,          // extra field length
            );

            $archive .= $localHeader.$name.$content;

            // Central directory header
            $centralDir .= pack(
                'VvvvvvvVVVvvvvvVV',
                0x02014B50, // signature
                20,         // version made by
                20,         // version needed
                0,          // flags
                0,          // method (STORE)
                0,          // mod time
                0,          // mod date
                $crc,
                $size,
                $size,
                $nameLen,
                0,          // extra len
                0,          // comment len
                0,          // disk start
                0,          // internal attr
                0,          // external attr
                $offset,
            ).$name;

            $offset += strlen($localHeader) + $nameLen + $size;
            $count++;
        }

        $centralDirSize = strlen($centralDir);
        $eocd = pack(
            'VvvvvVVv',
            0x06054B50, // EOCD signature
            0,          // disk number
            0,          // central dir disk
            $count,
            $count,
            $centralDirSize,
            $offset,
            0,          // comment length
        );

        return $archive.$centralDir.$eocd;
    }
}
