<?php

namespace App\Console\Commands;

use App\Support\TransportFamilyStockGuardException;
use App\Support\TransportFamilyStockImporter;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Set the central-office ("Central Office(Farm)") stock for the Transport
 * category and for the Family Quarter sector from the two committed sheet
 * CSVs (database/data/Update_Transport_20.10.2026.csv and
 * database/data/Family_Quarter.csv).
 *
 * The command is a thin console wrapper around TransportFamilyStockImporter:
 * - default run         preflight -> apply (writes stock, ledger, and the
 *                       Family Quarter sector / category when missing);
 * - --dry-run           preflight only, no writes;
 * - --verify            compare current stock against the CSVs, no writes;
 * - --force             re-apply even when this exact import run_hash was
 *                       already recorded.
 *
 * Preflight/apply reports are compact metric/value tables so a failed run can
 * be diagnosed from the console output alone (blockers are also repeated as
 * bullet lines and the guard exception is caught for a clean exit code).
 */
class ApplyTransportFamilyStock extends Command
{
    protected $signature = 'scm:apply-transport-family-stock
                            {--company-id= : Company id; defaults to the central office sector company}
                            {--central-sector=Central Office(Farm) : Central office sector name}
                            {--transport-csv= : Absolute path; defaults to database/data/Update_Transport_20.10.2026.csv}
                            {--family-csv= : Absolute path; defaults to database/data/Family_Quarter.csv}
                            {--user-id= : Attribution user id; defaults to the first live user}
                            {--dry-run : Preflight and report only}
                            {--verify : Verify current stock against the CSVs without writing}
                            {--force : Re-apply even if this exact import was already recorded}
                            {--strict : Treat warnings as failures}
                            {--allow-existing-sector : Accepted for compatibility; an existing Family Quarter sector is reused}';

    protected $description = 'Set central-office transport and Family Quarter stock from committed sheet CSVs';

    public function handle(TransportFamilyStockImporter $importer): int
    {
        $options = $this->buildOptions();

        try {
            if ((bool) $this->option('verify')) {
                return $this->handleVerify($importer, $options);
            }

            return $this->handleApply($importer, $options);
        } catch (TransportFamilyStockGuardException $exception) {
            $this->error($exception->getMessage());

            foreach ($exception->blockers() as $blocker) {
                $this->error('  - '.$blocker);
            }

            return self::FAILURE;
        } catch (Throwable $exception) {
            $this->error('Transport/Family stock import failed: '.$exception->getMessage());

            Log::error('Transport/Family stock import command failed', [
                'message' => $exception->getMessage(),
                'options' => $options,
                'trace' => $exception->getTraceAsString(),
            ]);

            return self::FAILURE;
        }
    }

    /**
     * Preflight, then optionally apply, printing the importer report.
     *
     * @param  array<string, mixed>  $options
     */
    private function handleApply(TransportFamilyStockImporter $importer, array $options): int
    {
        if ((bool) $this->option('dry-run')) {
            $report = $importer->preflight($options);
            $this->info('Preflight report (dry run):');
            $this->renderReport($report);

            if (($report['ok'] ?? false) !== true) {
                $this->error(sprintf(
                    'Preflight failed with %d blocker(s); nothing was written.',
                    count($report['blockers'] ?? [])
                ));

                return self::FAILURE;
            }

            $this->info('Dry run: no writes');

            return self::SUCCESS;
        }

        // apply() runs its own preflight under the advisory lock; re-running
        // the preflight here would triple the read load on a large import.
        $report = $importer->apply($options);
        $this->info('Applied report:');
        $this->renderReport($report);
        $this->line('Run hash: '.($report['run_hash'] ?? '-'));
        $this->renderSummary($report['summary'] ?? []);

        if (($report['ok'] ?? false) !== true) {
            $this->error(sprintf(
                'Apply failed with %d blocker(s); see the blockers above.',
                count($report['blockers'] ?? [])
            ));

            return self::FAILURE;
        }

        $this->info(sprintf(
            'Applied %d stock pair(s) for company %s.',
            (int) ($report['stock']['pairs'] ?? 0),
            $report['company_id'] ?? '-'
        ));

        return self::SUCCESS;
    }

    /**
     * Compare the live stock against the committed sheets without writing.
     *
     * @param  array<string, mixed>  $options
     */
    private function handleVerify(TransportFamilyStockImporter $importer, array $options): int
    {
        $report = $importer->verify($options);
        $mismatches = $report['mismatches'] ?? [];

        $this->info(sprintf(
            'Verified %d stock pair(s): %d mismatch(es).',
            (int) ($report['checked'] ?? 0),
            count($mismatches)
        ));

        if ($mismatches !== []) {
            $rows = [];
            foreach ($mismatches as $mismatch) {
                $rows[] = [
                    $mismatch['sheet'] ?? '-',
                    $mismatch['code'] ?? '-',
                    $mismatch['name'] ?? '-',
                    $this->formatQty($mismatch['expected_good'] ?? 0),
                    $this->formatQty($mismatch['actual_good'] ?? 0),
                    $this->formatQty($mismatch['expected_used'] ?? 0),
                    $this->formatQty($mismatch['actual_used'] ?? 0),
                ];
            }

            $this->table(
                ['sheet', 'code', 'name', 'expected good', 'actual good', 'expected used', 'actual used'],
                $rows
            );
        }

        $warnings = $report['warnings'] ?? [];
        if ($warnings !== []) {
            $this->newLine();
            $this->warn('Warnings:');
            foreach ($warnings as $warning) {
                $this->warn('  - '.$warning);
            }
        }

        $this->renderSummary($report['summary'] ?? []);

        if (($report['ok'] ?? false) !== true) {
            $this->error('Verification failed: stock does not match the committed sheets.');

            return self::FAILURE;
        }

        $this->info('Verification passed: stock matches the committed sheets.');

        return self::SUCCESS;
    }

    /**
     * Print the preflight/apply report as compact metric/value tables.
     *
     * @param  array<string, mixed>  $report
     */
    private function renderReport(array $report): void
    {
        $centralSector = $report['central_sector'] ?? [];
        $familySector = $report['family_sector'] ?? [];
        $transportCategory = $report['categories']['transport'] ?? [];
        $familyCategory = $report['categories']['family'] ?? [];

        $familyNotes = [];
        if (($familySector['created'] ?? false) === true) {
            $familyNotes[] = 'created';
        }
        if (($familySector['restored'] ?? false) === true) {
            $familyNotes[] = 'restored';
        }

        $this->line('Company: '.($report['company_id'] ?? '-'));

        $this->table(['target', 'id', 'name', 'notes'], [
            ['Central sector', $centralSector['id'] ?? '-', $centralSector['name'] ?? '-', ''],
            ['Family Quarter', $familySector['id'] ?? '-', $familySector['name'] ?? '-', implode(', ', $familyNotes)],
            ['Transport category', $transportCategory['id'] ?? '-', $transportCategory['name'] ?? '-', ''],
            ['Family category', $familyCategory['id'] ?? '-', $familyCategory['name'] ?? '-', ''],
        ]);

        $sheetRows = [];
        foreach (['transport' => 'Transport', 'family' => 'Family Quarter'] as $key => $label) {
            $sheet = $report['sheets'][$key] ?? [];
            $sheetRows[] = [
                $label,
                $sheet['path'] ?? '-',
                (string) ($sheet['rows'] ?? 0),
                $this->formatQty($sheet['sum_good'] ?? 0),
                $this->formatQty($sheet['sum_used'] ?? 0),
            ];
        }

        $this->table(['sheet', 'path', 'rows', 'sum good', 'sum used'], $sheetRows);

        $products = $report['products'] ?? [];
        $stock = $report['stock'] ?? [];

        $goodMovement = $this->formatQty($stock['pre_good'] ?? 0)
            .' -> '.$this->formatQty($stock['target_good'] ?? 0);
        $usedMovement = $this->formatQty($stock['pre_used'] ?? 0)
            .' -> '.$this->formatQty($stock['target_used'] ?? 0);

        $this->table(['metric', 'value'], [
            ['products matched', (string) ($products['matched'] ?? 0)],
            ['products created', (string) ($products['created'] ?? 0)],
            ['products restored', (string) ($products['restored'] ?? 0)],
            ['products missing', (string) ($products['missing'] ?? 0)],
            ['stock pairs', (string) ($stock['pairs'] ?? 0)],
            ['stock updated', (string) ($stock['updated'] ?? 0)],
            ['stock unchanged', (string) ($stock['unchanged'] ?? 0)],
            ['stock skipped', (string) ($stock['skipped'] ?? 0)],
            ['duplicates planned', (string) ($stock['duplicates_planned'] ?? 0)],
            ['duplicates consolidated', (string) ($stock['duplicates_consolidated'] ?? 0)],
            ['used preserved', (string) ($stock['used_preserved'] ?? 0)],
            ['ledger rows', (string) ($stock['ledger_rows'] ?? 0)],
            ['good (pre -> target)', $goodMovement],
            ['used (pre -> target)', $usedMovement],
        ]);

        $warnings = $report['warnings'] ?? [];
        if ($warnings !== []) {
            $this->newLine();
            $this->warn('Warnings:');
            foreach ($warnings as $warning) {
                $this->warn('  - '.$warning);
            }
        }

        $blockers = $report['blockers'] ?? [];
        if ($blockers !== []) {
            $this->newLine();
            $this->error('Blockers:');
            foreach ($blockers as $blocker) {
                $this->error('  - '.$blocker);
            }
        }
    }

    /**
     * @param  array<int, string>  $summary
     */
    private function renderSummary(array $summary): void
    {
        if ($summary === []) {
            return;
        }

        $this->newLine();
        $this->line('Summary:');
        foreach ($summary as $line) {
            $this->line('  - '.$line);
        }
    }

    /**
     * Build the importer option bag from the console input. Empty options are
     * omitted so the importer's own defaults apply.
     *
     * @return array{company_id: int|null, central_sector: string, user_id: int|null, force: bool, strict: bool, allow_existing_sector: bool, transport_csv?: string, family_csv?: string}
     */
    private function buildOptions(): array
    {
        $options = [
            'company_id' => $this->intOption('company-id'),
            'central_sector' => (string) ($this->option('central-sector') ?: 'Central Office(Farm)'),
            'user_id' => $this->intOption('user-id'),
            'force' => (bool) $this->option('force'),
            'strict' => (bool) $this->option('strict'),
            'allow_existing_sector' => (bool) $this->option('allow-existing-sector'),
        ];

        foreach (['transport-csv' => 'transport_csv', 'family-csv' => 'family_csv'] as $option => $key) {
            $path = $this->option($option);

            if (is_string($path) && trim($path) !== '') {
                $options[$key] = $path;
            }
        }

        return $options;
    }

    private function intOption(string $name): ?int
    {
        $value = $this->option($name);

        return $value !== null && trim((string) $value) !== '' ? (int) $value : null;
    }

    /**
     * Render a quantity without trailing zeroes ("15.00" -> "15").
     */
    private function formatQty(mixed $value): string
    {
        $formatted = rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.');

        return $formatted === '' || $formatted === '-' ? '0' : $formatted;
    }
}
