<?php

namespace App\Support;

class SectorStockRowNormalizer
{
    /**
     * @param  array<string, string>  $row
     * @return array<string, string|null>
     */
    public static function normalize(array $row): array
    {
        $sectorTab = trim($row['sector_tab'] ?? $row['sector'] ?? '');
        $oldProductId = trim($row['old_product_id'] ?? '');
        $itemCode = trim($row['item_code'] ?? '');
        $productSku = trim($row['product_sku'] ?? '');
        if ($oldProductId === '' && $itemCode !== '') {
            $oldProductId = $itemCode;
        }
        if ($oldProductId === '' && $productSku !== '' && ! self::looksLikeScmProductId($productSku)) {
            $oldProductId = $productSku;
        }
        if ($productSku === '' && $itemCode !== '' && self::looksLikeScmProductId($itemCode)) {
            $productSku = $itemCode;
        }
        $productName = trim($row['product_name'] ?? $row['item_name'] ?? '');
        $goodQty = trim($row['good_qty'] ?? '');
        $usedQty = trim($row['used_qty'] ?? '');
        $totalQty = trim($row['total_qty'] ?? '');

        $batchNo = self::firstNonEmptyValue($row, ['batch_no', 'batchNo', 'batch']);
        $lotNo = self::firstNonEmptyValue($row, ['lot_no', 'lotNo', 'lot']);
        $serialNo = self::firstNonEmptyValue($row, ['serial_no', 'serialNo', 'serial']);

        return [
            'sector_tab' => $sectorTab,
            'old_product_id' => $oldProductId,
            'product_sku' => $productSku,
            'product_name' => $productName,
            'item_code' => $itemCode,
            'item_name' => $productName,
            'good_qty' => $goodQty === '' ? '0' : $goodQty,
            'used_qty' => $usedQty === '' ? '0' : $usedQty,
            'total_qty' => $totalQty === '' ? '0' : $totalQty,
            'batch_no' => $batchNo === '' ? null : $batchNo,
            'lot_no' => $lotNo === '' ? null : $lotNo,
            'serial_no' => $serialNo === '' ? null : $serialNo,
        ];
    }

    /**
     * Good + used are primary; adjust total_qty when it disagrees.
     *
     * @param  list<array<string, string>>  $rows
     * @return array{0: list<array<string, string>>, 1: list<string>}
     */
    public static function normalizeQuantities(array $rows): array
    {
        $adjustments = [];
        foreach ($rows as $i => $row) {
            $good = (float) ($row['good_qty'] ?? 0);
            $used = (float) ($row['used_qty'] ?? 0);
            $total = (float) ($row['total_qty'] ?? 0);
            $computed = $good + $used;
            if (abs($total - $computed) > 0.0001) {
                $adjustments[] = 'TOTAL_ADJUSTED row '.($i + 1)
                    .' name='.$row['product_name']
                    .' good='.$good.' used='.$used.' total='.$total.' -> '.self::formatQty($computed);
                $rows[$i]['total_qty'] = self::formatQty($computed);
            }
        }

        return [$rows, $adjustments];
    }

    public static function formatQty(float $qty): string
    {
        if (abs($qty - (int) $qty) < 0.0001) {
            return (string) (int) $qty;
        }

        return rtrim(rtrim(sprintf('%.4f', $qty), '0'), '.');
    }

    /**
     * @param  list<string>  $keys
     */
    private static function firstNonEmptyValue(array $row, array $keys): string
    {
        foreach ($keys as $key) {
            $value = trim((string) ($row[$key] ?? ''));
            if ($value !== '') {
                return $value;
            }
        }

        return '';
    }

    public static function looksLikeScmProductId(string $code): bool
    {
        return (bool) preg_match('/^P\d+/i', trim($code));
    }

    /**
     * @return list<array<string, string>>
     */
    public static function readCsv(string $path): array
    {
        $handle = fopen($path, 'r');
        if ($handle === false) {
            throw new \RuntimeException("Cannot open {$path}");
        }

        $header = fgetcsv($handle);
        if ($header === false) {
            fclose($handle);

            return [];
        }
        $header = array_map(static fn ($h) => trim((string) $h), $header);

        $rows = [];
        while (($data = fgetcsv($handle)) !== false) {
            if (count(array_filter($data, static fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }
            $raw = [];
            foreach ($header as $i => $key) {
                $raw[$key] = trim((string) ($data[$i] ?? ''));
            }
            $normalized = self::normalize($raw);
            if ($normalized['product_name'] === '' || $normalized['item_code'] === 'Item Code') {
                continue;
            }
            $rows[] = $normalized;
        }
        fclose($handle);

        return $rows;
    }

    /**
     * @return array<string, int>
     */
    public static function parseOldIdMapOption(string $raw): array
    {
        $map = [];
        foreach (explode(';', $raw) as $pair) {
            $pair = trim($pair);
            if ($pair === '' || ! str_contains($pair, '=')) {
                continue;
            }
            [$code, $id] = array_map('trim', explode('=', $pair, 2));
            if ($code !== '' && $id !== '' && ctype_digit($id)) {
                $map[$code] = (int) $id;
            }
        }

        return $map;
    }
}
