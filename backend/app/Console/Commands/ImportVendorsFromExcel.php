<?php

namespace App\Console\Commands;

use App\Models\Vendor;
use App\Models\VendorInfo;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

class ImportVendorsFromExcel extends Command
{
    protected $signature = 'scm:import-vendors
                            {path : Absolute path to CSV or XLSX (CSV preferred)}
                            {--dry-run : Parse and report without writing}
                            {--sheet=Sheet1 : Unused for CSV; reserved for future XLSX}';

    protected $description = 'Upsert vendors from Vendor List CSV/Excel (company_id + vendor_code)';

    public function handle(): int
    {
        $path = $this->argument('path');
        if (! is_readable($path)) {
            $this->error("File not readable: {$path}");

            return self::FAILURE;
        }

        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        if ($ext !== 'csv') {
            $this->error('Provide a .csv file (convert XLSX with the docs/templates/imports helper).');

            return self::FAILURE;
        }

        $rows = $this->readCsv($path);
        if ($rows === []) {
            $this->warn('No data rows found.');

            return self::SUCCESS;
        }

        $this->info('Parsed '.count($rows).' vendor rows from '.$path);

        if ($this->option('dry-run')) {
            $sample = $rows[0];
            $this->line('Dry-run sample mapped vendor_code='.$sample['vendor_code']
                .' category='.$sample['vendor_category']
                .' type='.$sample['vendor_type']);

            return self::SUCCESS;
        }

        $created = 0;
        $updated = 0;
        $infoTouched = 0;
        $errors = 0;

        DB::beginTransaction();
        try {
            foreach ($rows as $index => $row) {
                try {
                    $result = $this->upsertVendor($row);
                    if ($result['created']) {
                        $created++;
                    } else {
                        $updated++;
                    }
                    if ($result['info']) {
                        $infoTouched++;
                    }
                } catch (Throwable $e) {
                    $errors++;
                    $this->error('Row '.($index + 2).' ('.$row['vendor_code'].'): '.$e->getMessage());
                }
            }

            if ($errors > 0) {
                DB::rollBack();
                $this->error("Rolled back due to {$errors} error(s).");

                return self::FAILURE;
            }

            DB::commit();
        } catch (Throwable $e) {
            DB::rollBack();
            $this->error('Import failed: '.$e->getMessage());

            return self::FAILURE;
        }

        $this->info("Done. created={$created} updated={$updated} vendor_info_upserted={$infoTouched}");

        return self::SUCCESS;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function readCsv(string $path): array
    {
        $handle = fopen($path, 'rb');
        if ($handle === false) {
            throw new \RuntimeException("Cannot open {$path}");
        }

        $headers = fgetcsv($handle);
        if ($headers === false) {
            fclose($handle);

            return [];
        }

        $headers = array_map(static fn ($h) => trim((string) $h), $headers);
        $out = [];

        while (($data = fgetcsv($handle)) !== false) {
            if (count($data) === 1 && ($data[0] === null || $data[0] === '')) {
                continue;
            }
            $assoc = [];
            foreach ($headers as $i => $header) {
                if ($header === '') {
                    continue;
                }
                $assoc[$header] = $data[$i] ?? null;
            }
            $mapped = $this->mapRow($assoc);
            if ($mapped !== null) {
                $out[] = $mapped;
            }
        }

        fclose($handle);

        return $out;
    }

    /**
     * @param  array<string, mixed>  $assoc
     * @return array<string, mixed>|null
     */
    private function mapRow(array $assoc): ?array
    {
        $legal = $this->str($assoc['legal_name'] ?? null);
        $code = $this->str($assoc['vendor_code'] ?? null);
        if ($legal === '' || $code === '') {
            return null;
        }

        $companyId = (int) ($assoc['company_id'] ?? 0);
        if ($companyId <= 0) {
            return null;
        }

        $category = strtolower($this->str($assoc['vendor_category'] ?? 'local'));
        if (! in_array($category, ['local', 'fixed', 'foreign'], true)) {
            $category = 'local';
        }

        $typeRaw = strtolower($this->str($assoc['vendor_type'] ?? 'reseller'));
        $type = match ($typeRaw) {
            'manufacturer' => 'manufacturer',
            'reseller' => 'reseller',
            'supplier' => 'reseller',
            default => 'reseller',
        };

        $address = $this->str($assoc['Address'] ?? null);
        $productCategory = $this->str($assoc['Product Category'] ?? null);
        $phone = $this->normalizePhone($assoc['phone(SMS)'] ?? null);
        $altPhone = $this->normalizePhone($assoc['Alter Phone No'] ?? null);
        $searchText = $this->str($assoc['search_text'] ?? null);
        if ($productCategory !== '') {
            $marker = 'Product Category: '.$productCategory;
            if ($searchText === '') {
                $searchText = $code.' | '.$legal.' | '.$marker;
            } elseif (! str_contains($searchText, 'Product Category:')) {
                $searchText .= ' | '.$marker;
            }
        }

        $contactName = $this->parseContactName($searchText);
        if ($contactName === '') {
            $contactName = $legal;
        }

        return [
            'company_id' => $companyId,
            'vendor_code' => $code,
            'legal_name' => $legal,
            'display_name' => $this->str($assoc['display_name'] ?? null) ?: $legal,
            'phone' => $phone !== '' ? $phone : null,
            'email' => $this->nullableStr($assoc['email'] ?? null),
            'vendor_category' => $category,
            'vendor_type' => $type,
            'status' => $this->str($assoc['status'] ?? null) ?: 'active',
            'tin_no' => $this->nullableStr($assoc['tin_no'] ?? null),
            'vat_no' => $this->nullableStr($assoc['vat_no'] ?? null),
            'bin_no' => $this->nullableStr($assoc['bin_no'] ?? null),
            'trade_license_no' => $this->nullableStr($assoc['trade_license_no'] ?? null),
            'payment_term_days' => (int) ($assoc['payment_term_days'] ?? 0),
            'credit_limit' => (float) ($assoc['credit_limit'] ?? 0),
            'opening_balance' => (float) ($assoc['opening_balance'] ?? 0),
            'default_currency' => strtoupper($this->str($assoc['default_currency'] ?? null) ?: 'BDT'),
            'approval_status' => $this->str($assoc['approval_status'] ?? null) ?: 'draft',
            'risk_level' => $this->str($assoc['risk_level'] ?? null) ?: 'medium',
            'search_text' => $searchText !== '' ? $searchText : null,
            'address' => $address,
            'alt_phone' => $altPhone,
            'contact_name' => $contactName,
            'created_by' => $this->nullableInt($assoc['created_by'] ?? null),
            'updated_by' => $this->nullableInt($assoc['updated_by'] ?? null),
        ];
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array{created: bool, info: bool}
     */
    private function upsertVendor(array $row): array
    {
        $vendor = Vendor::withTrashed()
            ->where('company_id', $row['company_id'])
            ->where('vendor_code', $row['vendor_code'])
            ->first();

        $payload = [
            'company_id' => $row['company_id'],
            'vendor_code' => $row['vendor_code'],
            'legal_name' => $row['legal_name'],
            'display_name' => $row['display_name'],
            'phone' => $row['phone'],
            'email' => $row['email'],
            'vendor_category' => $row['vendor_category'],
            'vendor_type' => $row['vendor_type'],
            'status' => $row['status'],
            'tin_no' => $row['tin_no'],
            'vat_no' => $row['vat_no'],
            'bin_no' => $row['bin_no'],
            'trade_license_no' => $row['trade_license_no'],
            'payment_term_days' => $row['payment_term_days'],
            'credit_limit' => $row['credit_limit'],
            'opening_balance' => $row['opening_balance'],
            'default_currency' => $row['default_currency'],
            'approval_status' => $row['approval_status'],
            'risk_level' => $row['risk_level'],
            'search_text' => $row['search_text'],
            'updated_by' => $row['updated_by'],
        ];

        $created = false;
        if ($vendor) {
            if ($vendor->trashed()) {
                $vendor->restore();
            }
            $vendor->fill($payload);
            $vendor->save();
        } else {
            $payload['created_by'] = $row['created_by'];
            $vendor = Vendor::query()->create($payload);
            $created = true;
        }

        $infoPayload = [
            'contact_name' => $row['contact_name'] ?: $row['legal_name'],
            'role' => 'sales',
            'is_default' => true,
            // NOT NULL columns — placeholders when sheet has no bank data
            'bank_name' => '-',
            'account_name' => '-',
            'account_no' => '-',
            'address_line1' => $row['address'] !== '' ? $row['address'] : null,
            'alt_phone' => $row['alt_phone'] !== '' ? $row['alt_phone'] : null,
            'country_code' => 'BD',
            'status' => 'active',
            'updated_by' => $row['updated_by'],
        ];

        $info = VendorInfo::withTrashed()
            ->where('vendor_id', $vendor->id)
            ->where('is_default', true)
            ->first();

        if ($info) {
            if ($info->trashed()) {
                $info->restore();
            }
            // Keep existing real bank details if present
            if ($info->bank_name && $info->bank_name !== '-') {
                unset($infoPayload['bank_name'], $infoPayload['account_name'], $infoPayload['account_no']);
            }
            $info->fill($infoPayload);
            $info->save();
        } else {
            $infoPayload['vendor_id'] = $vendor->id;
            $infoPayload['created_by'] = $row['created_by'];
            VendorInfo::query()->create($infoPayload);
        }

        return ['created' => $created, 'info' => true];
    }

    private function parseContactName(string $searchText): string
    {
        if ($searchText === '') {
            return '';
        }
        if (preg_match('/Contact Person:\s*([^|]+)/i', $searchText, $m)) {
            return trim($m[1]);
        }

        return '';
    }

    private function normalizePhone(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '';
        }
        if (is_float($value) || is_int($value)) {
            // Excel stores phones as numbers, e.g. 1727061069.0
            $asInt = (int) $value;
            if ((float) $asInt === (float) $value) {
                return (string) $asInt;
            }

            return rtrim(rtrim(sprintf('%.0f', $value), '0'), '.');
        }

        $s = trim((string) $value);
        if (preg_match('/^\d+\.0$/', $s)) {
            return substr($s, 0, -2);
        }

        return $s;
    }

    private function str(mixed $value): string
    {
        if ($value === null) {
            return '';
        }

        return trim((string) $value);
    }

    private function nullableStr(mixed $value): ?string
    {
        $s = $this->str($value);

        return $s === '' ? null : $s;
    }

    private function nullableInt(mixed $value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (int) $value;
    }
}
