<?php

namespace App\Support;

/**
 * Reads the committed transport / family-quarter stock sheets.
 *
 * Both files are hand-maintained Excel exports, so the reader is deliberately
 * forgiving: it skips blank lines, repeated table headers and category banner
 * rows, aggregates duplicate item rows (same code, or same name when a row has
 * no code), and reports non-numeric / negative quantities as errors while
 * keeping Total-stock disagreements as warnings only.
 *
 * Column layout (0-based) is shared by both files:
 *   0 item code, 1 item name, 2 store stock (good), 4 store stock (use),
 *   5 total stock (ignored for writes), 6 unit.
 */
class TransportFamilyStockSheetReader
{
    /** Header detection: row[1] is exactly "item name" ... */
    private const NAME_HEADER = 'item name';

    /** ... or row[0] mentions "item code" and row[1] mentions "item name". */
    private const CODE_HEADER_PATTERN = '/item\s*code/i';

    private const NAME_HEADER_PATTERN = '/item\s*name/i';

    private const COL_CODE = 0;

    private const COL_NAME = 1;

    private const COL_GOOD = 2;

    private const COL_USED = 4;

    private const COL_TOTAL = 5;

    private const COL_UNIT = 6;

    /**
     * @return array{path:string,header_line:int,raw_rows:int,rows:list<array{code:string,name:string,good_qty:float,used_qty:float,total_qty:float,unit:string,source_rows:int}>,warnings:list<string>,errors:list<string>}
     */
    public function read(string $path): array
    {
        $report = [
            'path' => $path,
            'header_line' => 0,
            'raw_rows' => 0,
            'rows' => [],
            'warnings' => [],
            'errors' => [],
        ];

        if (! is_file($path) || ! is_readable($path)) {
            $report['errors'][] = 'CSV file is not readable: '.$path;

            return $report;
        }

        $handle = fopen($path, 'r');
        if ($handle === false) {
            $report['errors'][] = 'CSV file could not be opened: '.$path;

            return $report;
        }

        /** @var array<string, array<string, mixed>> $aggregated */
        $aggregated = [];
        $headerLine = 0;
        $lineNo = 0;

        while (($cells = fgetcsv($handle, null, ',', '"', '')) !== false) {
            $lineNo++;
            $cells = $this->normalizeCells($cells, $lineNo === 1);

            if ($this->isBlankRow($cells)) {
                continue;
            }

            if ($headerLine === 0) {
                // Anything before the real header is a title / category banner.
                if ($this->isHeaderRow($cells)) {
                    $headerLine = $lineNo;
                }

                continue;
            }

            if ($this->isHeaderRow($cells)) {
                continue;
            }

            $this->ingestRow($cells, $lineNo, $aggregated, $report);
        }

        fclose($handle);

        $report['raw_rows'] = $lineNo;
        $report['header_line'] = $headerLine;
        $report['rows'] = array_values($aggregated);

        if ($headerLine === 0) {
            $report['errors'][] = 'Header row ("Item Code" / "Item Name") was not found in '.basename($path).'.';
        } elseif ($report['rows'] === [] && $report['errors'] === []) {
            $report['errors'][] = 'No data rows were found in '.basename($path).'.';
        }

        return $report;
    }

    /**
     * @param  list<string|null>  $cells
     * @return array<int, string>
     */
    private function normalizeCells(array $cells, bool $stripBom): array
    {
        $normalized = [];

        foreach ($cells as $index => $cell) {
            $value = is_string($cell) ? $cell : '';
            if ($index === 0 && $stripBom) {
                // Excel writes a UTF-8 BOM on the first cell of the export.
                $value = preg_replace('/^\xEF\xBB\xBF/', '', $value) ?? $value;
            }
            $normalized[$index] = trim($value);
        }

        return $normalized;
    }

    /**
     * @param  array<int, string>  $cells
     */
    private function isBlankRow(array $cells): bool
    {
        foreach ($cells as $cell) {
            if ($cell !== '') {
                return false;
            }
        }

        return true;
    }

    /**
     * @param  array<int, string>  $cells
     */
    private function isHeaderRow(array $cells): bool
    {
        $name = mb_strtolower($this->cell($cells, self::COL_NAME));
        if ($name === self::NAME_HEADER) {
            return true;
        }

        return preg_match(self::CODE_HEADER_PATTERN, $this->cell($cells, self::COL_CODE)) === 1
            && preg_match(self::NAME_HEADER_PATTERN, $name) === 1;
    }

    /**
     * @param  array<int, string>  $cells
     * @param  array<string, array<string, mixed>>  $aggregated
     * @param  array{path:string,header_line:int,raw_rows:int,rows:list<array<string, mixed>>,warnings:list<string>,errors:list<string>}  $report
     */
    private function ingestRow(array $cells, int $lineNo, array &$aggregated, array &$report): void
    {
        $code = $this->cell($cells, self::COL_CODE);
        $name = $this->cell($cells, self::COL_NAME);
        $goodRaw = $this->cell($cells, self::COL_GOOD);
        $usedRaw = $this->cell($cells, self::COL_USED);
        $totalRaw = $this->cell($cells, self::COL_TOTAL);
        $unit = $this->cell($cells, self::COL_UNIT);

        if ($name === '' && $goodRaw === '' && $usedRaw === '' && $totalRaw === '') {
            // Category banner / spacer row (e.g. "Hardware Category ..."), not an item.
            return;
        }

        if ($name === '') {
            $report['errors'][] = sprintf(
                'line %d: item name is missing for code "%s".',
                $lineNo,
                $code
            );

            return;
        }

        $itemLabel = '"'.$name.'"'.($code !== '' ? ' ('.$code.')' : '');

        $good = $this->parseQty($goodRaw, 'store stock (good)', $itemLabel, $lineNo, $report);
        $used = $this->parseQty($usedRaw, 'store stock (use)', $itemLabel, $lineNo, $report);
        $total = $this->parseQty($totalRaw, 'total stock', $itemLabel, $lineNo, $report);

        if ($good === null || $used === null || $total === null) {
            return;
        }

        if ($totalRaw !== '' && abs($total - ($good + $used)) > 0.01) {
            $report['warnings'][] = sprintf(
                'line %d: Total %s does not match good %s + used %s for %s; good+used is authoritative.',
                $lineNo,
                $this->formatQty($total),
                $this->formatQty($good),
                $this->formatQty($used),
                $itemLabel
            );
        }

        $key = $code !== ''
            ? 'code:'.strtoupper($code)
            : 'name:'.mb_strtolower($name);

        if (! isset($aggregated[$key])) {
            $aggregated[$key] = [
                'code' => $code,
                'name' => $name,
                'good_qty' => 0.0,
                'used_qty' => 0.0,
                'total_qty' => 0.0,
                'unit' => $unit,
                'source_rows' => 0,
            ];
        }

        $row = &$aggregated[$key];

        if ($code !== '' && $row['name'] !== '' && mb_strtolower($row['name']) !== mb_strtolower($name)) {
            $report['errors'][] = sprintf(
                'line %d: code "%s" appears with two different names ("%s" and "%s").',
                $lineNo,
                $code,
                $row['name'],
                $name
            );
            unset($row);

            return;
        }

        if ($unit !== '' && $row['unit'] !== '' && strcasecmp($row['unit'], $unit) !== 0) {
            $report['warnings'][] = sprintf(
                'line %d: %s has two different units ("%s" and "%s"); keeping "%s".',
                $lineNo,
                $itemLabel,
                $row['unit'],
                $unit,
                $row['unit']
            );
        } elseif ($row['unit'] === '' && $unit !== '') {
            $row['unit'] = $unit;
        }

        $row['good_qty'] = (float) $row['good_qty'] + $good;
        $row['used_qty'] = (float) $row['used_qty'] + $used;
        $row['total_qty'] = (float) $row['total_qty'] + $total;
        $row['source_rows'] = (int) $row['source_rows'] + 1;

        unset($row);
    }

    /**
     * @param  array{path:string,header_line:int,raw_rows:int,rows:list<array<string, mixed>>,warnings:list<string>,errors:list<string>}  $report
     */
    private function parseQty(string $raw, string $label, string $itemLabel, int $lineNo, array &$report): ?float
    {
        $value = str_replace([',', ' ', "\u{00A0}", "\u{202F}"], '', $raw);

        if ($value === '') {
            return 0.0;
        }

        if (! is_numeric($value)) {
            $report['errors'][] = sprintf(
                'line %d: %s "%s" is not numeric for %s.',
                $lineNo,
                $label,
                $raw,
                $itemLabel
            );

            return null;
        }

        $qty = (float) $value;

        if ($qty < 0) {
            $report['errors'][] = sprintf(
                'line %d: %s %s is negative for %s.',
                $lineNo,
                $label,
                $this->formatQty($qty),
                $itemLabel
            );

            return null;
        }

        return $qty;
    }

    /**
     * @param  array<int, string>  $cells
     */
    private function cell(array $cells, int $index): string
    {
        return trim((string) ($cells[$index] ?? ''));
    }

    private function formatQty(float $qty): string
    {
        if (abs($qty - (int) $qty) < 0.0001) {
            return (string) (int) $qty;
        }

        return rtrim(rtrim(sprintf('%.4f', $qty), '0'), '.');
    }
}
