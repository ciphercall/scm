<?php

namespace App\Support;

use App\Jobs\RefreshScmStockMaterializedViewsJob;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductAllowedUom;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\StockLedger;
use App\Models\Unit;
use App\Services\StockLedgerService;
use App\Services\StockService;
use App\Services\StockValuationService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use RuntimeException;
use Throwable;

/**
 * Guarded, idempotent replacement of the central-office transport stock and of
 * the Family Quarter stock from the two committed CSVs.
 *
 * Everything the import will touch is inspected first (preflight) and any
 * ambiguity that could silently destroy stock — duplicate canonical rows,
 * reservations, foreign custody, open documents — becomes a blocker instead of
 * being overwritten. apply() re-runs the same inspection under an advisory lock
 * and inside one transaction, sets the exact quantities through
 * SectorStockSyncService, posts a single balancing ledger row per changed pair
 * and re-verifies before committing.
 */
class TransportFamilyStockImporter
{
    private const TOLERANCE = 0.0001;

    private const DOCUMENT_TYPE = 'TransportFamilyStockImport';

    private const CUSTODY_SOURCE = 'SectorStockImport';

    private const LEDGER_SOURCE = 'transport_family_stock';

    private const MOVEMENT_TYPE = 'transport_family_stock_set';

    private const FAMILY_SECTOR_NAME = 'Family Quarter';

    private const TRANSPORT_CATEGORY_NAME = 'Transport';

    private const FAMILY_CATEGORY_NAME = 'General';

    private const ID_CHUNK = 500;

    private const REQUIRED_TABLES = [
        'sectors',
        'products',
        'categories',
        'units',
        'stocks',
        'stock_ledgers',
        'stock_valuations',
        'stock_custody_assignments',
        'product_allowed_uoms',
    ];

    private const REQUIRED_STOCK_COLUMNS = ['stockCondition', 'stockPool', 'uomId', 'bookValue'];

    private ?TransportFamilyStockSheetReader $reader = null;

    /** @var array<string, int> */
    private array $unitCache = [];

    /** @var array<int, bool> */
    private array $liveUnitIds = [];

    /** @var array<string, bool> */
    private array $columnCache = [];

    private ?string $forcedRunHash = null;

    public function __construct(
        private StockService $stockService,
        private StockLedgerService $ledgerService,
        private SectorStockSyncService $syncService,
        private StockValuationService $valuationService,
    ) {}

    /**
     * @param  array{company_id?:int|null,central_sector?:string,transport_csv?:string,family_csv?:string,user_id?:int|null,force?:bool,strict?:bool,allow_existing_sector?:bool}  $options
     * @return array{ok:bool,blockers:list<string>,warnings:list<string>,run_hash:string,company_id:int,central_sector:array{id:int,name:string},family_sector:array{id:?int,name:string,created:bool,restored:bool},categories:array{transport:array{id:int,name:string},family:array{id:int,name:string}},sheets:array{transport:array{path:string,rows:int,sum_good:float,sum_used:float},family:array{path:string,rows:int,sum_good:float,sum_used:float}},products:array{matched:int,created:int,restored:int,missing:int},stock:array{pairs:int,updated:int,unchanged:int,ledger_rows:int,pre_good:float,target_good:float,pre_used:float,target_used:float},summary:list<string>}
     */
    public function preflight(array $options = []): array
    {
        return $this->inspect($options)['report'];
    }

    /**
     * @param  array{company_id?:int|null,central_sector?:string,transport_csv?:string,family_csv?:string,user_id?:int|null,force?:bool,strict?:bool,allow_existing_sector?:bool}  $options
     * @return array{ok:bool,blockers:list<string>,warnings:list<string>,run_hash:string,company_id:int,central_sector:array{id:int,name:string},family_sector:array{id:?int,name:string,created:bool,restored:bool},categories:array{transport:array{id:int,name:string},family:array{id:int,name:string}},sheets:array{transport:array{path:string,rows:int,sum_good:float,sum_used:float},family:array{path:string,rows:int,sum_good:float,sum_used:float}},products:array{matched:int,created:int,restored:int,missing:int},stock:array{pairs:int,updated:int,unchanged:int,ledger_rows:int,pre_good:float,target_good:float,pre_used:float,target_used:float},summary:list<string>}
     */
    public function apply(array $options = []): array
    {
        $preflight = $this->preflight($options);

        if (! $preflight['ok']) {
            throw new TransportFamilyStockGuardException($preflight['blockers']);
        }

        // Keep the hash computed by the preflight so the idempotency keys of
        // this run match the ones reported to the caller.
        $this->forcedRunHash = (string) $preflight['run_hash'];

        try {
            $report = DB::transaction(function () use ($options): array {
                DB::statement("SELECT pg_advisory_xact_lock(hashtext('scm_transport_family_stock_import'))");

                $context = $this->inspect($options);
                $report = $context['report'];

                if (! $report['ok']) {
                    throw new TransportFamilyStockGuardException($report['blockers']);
                }

                $companyId = (int) ($context['company_id'] ?? 0);
                $userId = (int) ($context['user_id'] ?? 0);
                $runHash = (string) $context['run_hash'];
                $central = $context['central'];

                if ($central === null || $companyId <= 0 || $userId <= 0) {
                    throw new TransportFamilyStockGuardException(
                        $report['blockers'] !== []
                            ? $report['blockers']
                            : ['Central sector, company or user could not be resolved.']
                    );
                }

                $familySector = $this->ensureFamilySector($context, $report);
                $transportCategory = $this->ensureCategory(
                    self::TRANSPORT_CATEGORY_NAME,
                    $companyId,
                    $userId,
                    $report,
                    'transport'
                );
                $familyCategory = $this->ensureCategory(
                    self::FAMILY_CATEGORY_NAME,
                    $companyId,
                    $userId,
                    $report,
                    'family'
                );

                $rows = $this->assignTargetSectors($context['rows'], $central, $familySector);
                $rows = $this->ensureProducts(
                    $rows,
                    $companyId,
                    $userId,
                    (int) $transportCategory->id,
                    (int) $familyCategory->id,
                    $report
                );

                $pairs = $this->buildPairs($rows);
                $stockState = $this->loadStockState($pairs);
                $this->guardPairs($pairs, $stockState, $report);
                $this->guardOpenDocuments($pairs, $report);

                if ($report['blockers'] !== []) {
                    throw new TransportFamilyStockGuardException($report['blockers']);
                }

                $this->summarisePairs($pairs, $report);

                $skippedKeys = $this->applyPairs($pairs, $companyId, $userId, $runHash, $report);

                $mismatches = $this->comparePairs($pairs, $skippedKeys);
                if ($mismatches !== []) {
                    throw new RuntimeException(
                        'Transport/Family stock import verification failed after writes: '
                        .$this->describeMismatches($mismatches)
                    );
                }

                $report['summary'] = $this->summaryLines($report);

                return $report;
            });
        } finally {
            $this->forcedRunHash = null;
        }

        if (DB::transactionLevel() === 0) {
            try {
                RefreshScmStockMaterializedViewsJob::dispatchSync();
            } catch (Throwable $exception) {
                Log::warning('Transport/Family stock import: materialized view refresh failed.', [
                    'error' => $exception->getMessage(),
                ]);
            }
        } else {
            // A caller-owned transaction (e.g. RefreshDatabase in tests) would
            // be aborted by REFRESH ... CONCURRENTLY; the caller can refresh.
            Log::info('Transport/Family stock import: materialized view refresh deferred while a transaction is open.');
        }

        Cache::flush();

        return $report;
    }

    /**
     * @param  array{company_id?:int|null,central_sector?:string,transport_csv?:string,family_csv?:string,user_id?:int|null,force?:bool,strict?:bool,allow_existing_sector?:bool}  $options
     * @return array{ok:bool,checked:int,mismatches:list<array{sheet:string,code:string,name:string,expected_good:float,actual_good:float,expected_used:float,actual_used:float}>,warnings:list<string>,summary:list<string>}
     */
    public function verify(array $options = []): array
    {
        $options = $this->resolveOptions($options);

        $report = [
            'ok' => true,
            'checked' => 0,
            'mismatches' => [],
            'warnings' => [],
            'summary' => [],
        ];

        $transportSheet = $this->reader()->read($options['transport_csv']);
        $familySheet = $this->reader()->read($options['family_csv']);

        foreach (['transport' => $transportSheet, 'family' => $familySheet] as $label => $sheet) {
            foreach ($sheet['errors'] as $error) {
                $report['warnings'][] = $label.': '.$error;
            }
            foreach ($sheet['warnings'] as $warning) {
                $report['warnings'][] = $label.': '.$warning;
            }
        }

        $centralCandidates = $this->findLiveSectorsByName($options['central_sector']);
        $central = $centralCandidates->count() === 1 ? $centralCandidates->first() : null;
        if ($central === null) {
            $report['warnings'][] = sprintf(
                'Central sector "%s" did not resolve to exactly one live sector; expected quantities cannot be located.',
                $options['central_sector']
            );
        }

        $companyId = $options['company_id']
            ?? ($central !== null ? (int) $central->companyId : null);

        $familySector = null;
        if ($companyId !== null) {
            $familyCandidates = $this->findLiveSectorsByName(self::FAMILY_SECTOR_NAME)
                ->filter(static fn (Sector $sector): bool => (int) $sector->companyId === $companyId)
                ->values();
            $familySector = $familyCandidates->count() === 1 ? $familyCandidates->first() : null;
            if ($familySector === null) {
                $report['warnings'][] = 'Family Quarter sector was not found for the resolved company; its rows are expected to hold nothing.';
            }
        } else {
            $report['warnings'][] = 'Company could not be resolved; verify compares against zero.';
        }

        $rows = array_merge(
            $this->resolveRows($transportSheet['rows'], 'transport', $companyId, $central, $report['warnings'])['rows'],
            $this->resolveRows($familySheet['rows'], 'family', $companyId, $familySector, $report['warnings'])['rows']
        );

        $pairs = $this->buildPairs($rows);

        $guardReport = [
            'blockers' => [],
            'warnings' => [],
        ];
        $stockState = $this->loadStockState($pairs);
        $this->guardPairs($pairs, $stockState, $guardReport);
        $this->guardOpenDocuments($pairs, $guardReport);

        $report['warnings'] = array_merge($report['warnings'], $guardReport['warnings']);
        $report['checked'] = count(array_filter(
            $pairs,
            static fn (array $pair): bool => ($pair['skip_reason'] ?? null) === null
        ));
        $report['mismatches'] = $this->comparePairs($pairs);
        $report['ok'] = $report['mismatches'] === [];

        $skipped = count($pairs) - $report['checked'];
        $report['summary'] = [
            sprintf('%d product/sector pair(s) checked.', $report['checked']),
            sprintf(
                '%d mismatch(es), %d warning(s), %d skipped pair(s).',
                count($report['mismatches']),
                count($report['warnings']),
                $skipped
            ),
        ];

        return $report;
    }

    // ------------------------------------------------------------------
    // Inspection (preflight)
    // ------------------------------------------------------------------

    /**
     * @return array{
     *   options: array<string, mixed>,
     *   report: array<string, mixed>,
     *   company_id: ?int,
     *   user_id: ?int,
     *   central: ?Sector,
     *   family: array{sector: ?Sector, trashed: ?Sector},
     *   transport_category: ?Category,
     *   family_category: ?Category,
     *   rows: list<array<string, mixed>>,
     *   pairs: array<string, array<string, mixed>>,
     *   run_hash: string
     * }
     */
    private function inspect(array $options): array
    {
        $options = $this->resolveOptions($options);
        $report = $this->emptyReport($options);

        $report['blockers'] = array_merge($report['blockers'], $this->checkSchema());

        $transportSheet = $this->reader()->read($options['transport_csv']);
        $familySheet = $this->reader()->read($options['family_csv']);

        $report['sheets']['transport'] = $this->sheetSummary($transportSheet);
        $report['sheets']['family'] = $this->sheetSummary($familySheet);

        $this->collectSheetMessages('transport', $transportSheet, $report);
        $this->collectSheetMessages('family', $familySheet, $report);

        // Central sector: must exist exactly once.
        $centralCandidates = $this->findLiveSectorsByName($options['central_sector']);
        $central = null;
        if ($centralCandidates->count() === 1) {
            $central = $centralCandidates->first();
            $report['central_sector'] = ['id' => (int) $central->id, 'name' => (string) $central->name];
        } elseif ($centralCandidates->isEmpty()) {
            $report['blockers'][] = sprintf(
                'Central sector "%s" was not found (live sectors only).',
                $options['central_sector']
            );
        } else {
            $report['blockers'][] = sprintf(
                'Central sector name "%s" matches %d live sectors; narrow it down before importing.',
                $options['central_sector'],
                $centralCandidates->count()
            );
        }

        // Company: explicit option wins, but must agree with the central sector.
        $centralCompanyId = $central !== null && $central->companyId !== null ? (int) $central->companyId : null;
        $companyId = $options['company_id'] ?? $centralCompanyId;
        if (
            $options['company_id'] !== null
            && $centralCompanyId !== null
            && $options['company_id'] !== $centralCompanyId
        ) {
            $report['blockers'][] = sprintf(
                'company_id %d does not match the central sector company %d.',
                $options['company_id'],
                $centralCompanyId
            );
        }
        if ($companyId === null) {
            $report['blockers'][] = 'Company could not be resolved; pass company_id or give the central sector a companyId.';
        } else {
            $report['company_id'] = $companyId;
        }

        // Categories (created during apply when missing).
        $transportCategory = null;
        $familyCategory = null;
        if ($companyId !== null) {
            [$transportCategory, $transportCategoryWarning] = $this->locateCategory(self::TRANSPORT_CATEGORY_NAME, $companyId);
            [$familyCategory, $familyCategoryWarning] = $this->locateCategory(self::FAMILY_CATEGORY_NAME, $companyId);

            foreach ([$transportCategoryWarning, $familyCategoryWarning] as $warning) {
                if ($warning !== null) {
                    $report['warnings'][] = $warning;
                }
            }

            $report['categories'] = [
                'transport' => [
                    'id' => $transportCategory !== null ? (int) $transportCategory->id : 0,
                    'name' => $transportCategory !== null ? (string) $transportCategory->name : self::TRANSPORT_CATEGORY_NAME,
                ],
                'family' => [
                    'id' => $familyCategory !== null ? (int) $familyCategory->id : 0,
                    'name' => $familyCategory !== null ? (string) $familyCategory->name : self::FAMILY_CATEGORY_NAME,
                ],
            ];

            if ($transportCategory === null) {
                $report['warnings'][] = sprintf(
                    'No live "%s" category for company %d; apply creates one.',
                    self::TRANSPORT_CATEGORY_NAME,
                    $companyId
                );
            }
            if ($familyCategory === null) {
                $report['warnings'][] = sprintf(
                    'No live "%s" category for company %d; apply creates one.',
                    self::FAMILY_CATEGORY_NAME,
                    $companyId
                );
            }
        }

        // Family Quarter sector: reused when present, restored when trashed,
        // created when missing. Its presence is never a blocker.
        $familySector = null;
        $familyTrashed = null;
        if ($companyId !== null) {
            $familyCandidates = $this->findLiveSectorsByName(self::FAMILY_SECTOR_NAME)
                ->filter(static fn (Sector $sector): bool => (int) $sector->companyId === $companyId)
                ->values();

            if ($familyCandidates->count() === 1) {
                $familySector = $familyCandidates->first();
                $report['family_sector'] = [
                    'id' => (int) $familySector->id,
                    'name' => (string) $familySector->name,
                    'created' => false,
                    'restored' => false,
                ];
                // Reusing the sector is expected on a re-run; it is never a blocker.
                $report['warnings'][] = sprintf(
                    'Family Quarter sector #%d already exists for company %d; it is reused and its stock is replaced.',
                    (int) $familySector->id,
                    $companyId
                );
            } elseif ($familyCandidates->count() > 1) {
                $report['blockers'][] = sprintf(
                    'Family Quarter name matches %d live sectors for company %d; expected exactly one.',
                    $familyCandidates->count(),
                    $companyId
                );
            } else {
                $trashedCandidates = Sector::onlyTrashed()
                    ->whereRaw('LOWER(TRIM(name)) = ?', [mb_strtolower(self::FAMILY_SECTOR_NAME)])
                    ->where('companyId', $companyId)
                    ->orderBy('id')
                    ->get();

                if ($trashedCandidates->isNotEmpty()) {
                    $familyTrashed = $trashedCandidates->first();
                    $report['family_sector'] = [
                        'id' => (int) $familyTrashed->id,
                        'name' => (string) $familyTrashed->name,
                        'created' => false,
                        'restored' => true,
                    ];
                    if ($trashedCandidates->count() > 1) {
                        $report['warnings'][] = sprintf(
                            '%d soft-deleted Family Quarter sectors exist; restoring the lowest id #%d.',
                            $trashedCandidates->count(),
                            (int) $familyTrashed->id
                        );
                    }
                } else {
                    $report['family_sector'] = [
                        'id' => null,
                        'name' => self::FAMILY_SECTOR_NAME,
                        'created' => true,
                        'restored' => false,
                    ];
                    $report['warnings'][] = sprintf(
                        'Family Quarter sector does not exist for company %d; apply creates it.',
                        $companyId
                    );
                }
            }
        }

        // Attribution user.
        $userId = $this->resolveUserId($options['user_id'], $report);

        $runHash = $this->forcedRunHash ?? $this->runHash($options, $companyId ?? 0, $central !== null ? (int) $central->id : 0);
        $report['run_hash'] = $runHash;

        // Read-only product resolution for every sheet row.
        $transportRows = $this->resolveRows(
            $transportSheet['rows'],
            'transport',
            $companyId,
            $central,
            $report['warnings']
        );
        $familyRows = $this->resolveRows(
            $familySheet['rows'],
            'family',
            $companyId,
            $familySector,
            $report['warnings']
        );

        $report['products'] = [
            'matched' => $transportRows['counts']['matched'] + $familyRows['counts']['matched'],
            'created' => $transportRows['counts']['created'] + $familyRows['counts']['created'],
            'restored' => $transportRows['counts']['restored'] + $familyRows['counts']['restored'],
            'missing' => $transportRows['counts']['missing'] + $familyRows['counts']['missing'],
        ];

        $rows = array_merge($transportRows['rows'], $familyRows['rows']);
        $pairs = $this->buildPairs($rows);
        $stockState = $this->loadStockState($pairs);
        $this->guardPairs($pairs, $stockState, $report);
        $this->guardOpenDocuments($pairs, $report);
        $this->summarisePairs($pairs, $report);

        if ($options['strict'] && $report['warnings'] !== []) {
            $report['blockers'] = array_merge($report['blockers'], $report['warnings']);
        }

        $report['ok'] = $report['blockers'] === [];
        $report['summary'] = $this->summaryLines($report);

        return [
            'options' => $options,
            'report' => $report,
            'company_id' => $companyId,
            'user_id' => $userId,
            'central' => $central,
            'family' => ['sector' => $familySector, 'trashed' => $familyTrashed],
            'transport_category' => $transportCategory,
            'family_category' => $familyCategory,
            'rows' => $rows,
            'pairs' => $pairs,
            'run_hash' => $runHash,
        ];
    }

    /**
     * @param  array<string, mixed>  $options
     * @return array{ok:bool,blockers:list<string>,warnings:list<string>,run_hash:string,company_id:int,central_sector:array{id:int,name:string},family_sector:array{id:?int,name:string,created:bool,restored:bool},categories:array<string,array{id:int,name:string}>,sheets:array<string,array{path:string,rows:int,sum_good:float,sum_used:float}>,products:array{matched:int,created:int,restored:int,missing:int},stock:array{pairs:int,updated:int,unchanged:int,ledger_rows:int,pre_good:float,target_good:float,pre_used:float,target_used:float},summary:list<string>}
     */
    private function emptyReport(array $options): array
    {
        return [
            'ok' => true,
            'blockers' => [],
            'warnings' => [],
            'run_hash' => '',
            'company_id' => 0,
            'central_sector' => ['id' => 0, 'name' => $options['central_sector']],
            'family_sector' => [
                'id' => null,
                'name' => self::FAMILY_SECTOR_NAME,
                'created' => false,
                'restored' => false,
            ],
            'categories' => [
                'transport' => ['id' => 0, 'name' => self::TRANSPORT_CATEGORY_NAME],
                'family' => ['id' => 0, 'name' => self::FAMILY_CATEGORY_NAME],
            ],
            'sheets' => [
                'transport' => ['path' => $options['transport_csv'], 'rows' => 0, 'sum_good' => 0.0, 'sum_used' => 0.0],
                'family' => ['path' => $options['family_csv'], 'rows' => 0, 'sum_good' => 0.0, 'sum_used' => 0.0],
            ],
            'products' => ['matched' => 0, 'created' => 0, 'restored' => 0, 'missing' => 0],
            'stock' => [
                'pairs' => 0,
                'updated' => 0,
                'unchanged' => 0,
                'skipped' => 0,
                'ledger_rows' => 0,
                'duplicates_planned' => 0,
                'duplicates_consolidated' => 0,
                'used_preserved' => 0,
                'pre_good' => 0.0,
                'target_good' => 0.0,
                'pre_used' => 0.0,
                'target_used' => 0.0,
            ],
            'summary' => [],
        ];
    }

    /**
     * `allow_existing_sector` is accepted for compatibility only: an existing
     * Family Quarter sector is always reused (reported as a warning), never a
     * blocker.
     *
     * @param  array<string, mixed>  $options
     * @return array{company_id:?int,central_sector:string,transport_csv:string,family_csv:string,user_id:?int,force:bool,strict:bool,allow_existing_sector:bool}
     */
    private function resolveOptions(array $options): array
    {
        $centralSector = trim((string) ($options['central_sector'] ?? ''));
        $companyId = $options['company_id'] ?? null;
        $userId = $options['user_id'] ?? null;

        return [
            'company_id' => $companyId === null || $companyId === '' ? null : (int) $companyId,
            'central_sector' => $centralSector !== '' ? $centralSector : 'Central Office(Farm)',
            'transport_csv' => (string) ($options['transport_csv'] ?? database_path('data/Update_Transport_20.10.2026.csv')),
            'family_csv' => (string) ($options['family_csv'] ?? database_path('data/Family_Quarter.csv')),
            'user_id' => $userId === null || $userId === '' ? null : (int) $userId,
            'force' => (bool) ($options['force'] ?? false),
            'strict' => (bool) ($options['strict'] ?? false),
            'allow_existing_sector' => (bool) ($options['allow_existing_sector'] ?? false),
        ];
    }

    /**
     * @return list<string>
     */
    private function checkSchema(): array
    {
        $blockers = [];

        foreach (self::REQUIRED_TABLES as $table) {
            if (! Schema::hasTable($table)) {
                $blockers[] = sprintf('Required table "%s" is missing.', $table);
            }
        }

        if (Schema::hasTable('stocks')) {
            foreach (self::REQUIRED_STOCK_COLUMNS as $column) {
                if (! Schema::hasColumn('stocks', $column)) {
                    $blockers[] = sprintf('Required column stocks."%s" is missing.', $column);
                }
            }
        }

        // Idempotency keys live on stock_ledgers.sourceKey (unique).
        if (Schema::hasTable('stock_ledgers') && ! Schema::hasColumn('stock_ledgers', 'sourceKey')) {
            $blockers[] = 'Required column stock_ledgers."sourceKey" is missing.';
        }

        return $blockers;
    }

    /**
     * @param  array<string, mixed>  $sheet
     * @return array{path:string,rows:int,sum_good:float,sum_used:float}
     */
    private function sheetSummary(array $sheet): array
    {
        return [
            'path' => (string) $sheet['path'],
            'rows' => count($sheet['rows']),
            'sum_good' => (float) array_sum(array_column($sheet['rows'], 'good_qty')),
            'sum_used' => (float) array_sum(array_column($sheet['rows'], 'used_qty')),
        ];
    }

    /**
     * @param  array<string, mixed>  $sheet
     * @param  array<string, mixed>  $report
     */
    private function collectSheetMessages(string $label, array $sheet, array &$report): void
    {
        foreach ($sheet['errors'] as $error) {
            $report['blockers'][] = $label.' sheet: '.$error;
        }

        foreach ($sheet['warnings'] as $warning) {
            $report['warnings'][] = $label.' sheet: '.$warning;
        }
    }

    private function runHash(array $options, int $companyId, int $centralSectorId): string
    {
        $transportCsv = @file_get_contents($options['transport_csv']);
        $familyCsv = @file_get_contents($options['family_csv']);

        $hash = hash(
            'sha256',
            (string) $transportCsv
            .(string) $familyCsv
            .$companyId
            .$centralSectorId
            .self::FAMILY_SECTOR_NAME
        );

        if ($options['force']) {
            $hash .= ':manual:'.now()->format('YmdHis');
        }

        return $hash;
    }

    /**
     * @param  array<string, mixed>  $report
     */
    private function resolveUserId(?int $requestedUserId, array &$report): ?int
    {
        if (! Schema::hasTable('users')) {
            $report['blockers'][] = 'Required table "users" is missing.';

            return null;
        }

        if ($requestedUserId !== null) {
            $exists = DB::table('users')->where('id', $requestedUserId)->exists();
            if ($exists) {
                return $requestedUserId;
            }

            $report['warnings'][] = sprintf(
                'user_id %d does not exist; falling back to the first user.',
                $requestedUserId
            );
        }

        $firstUserId = DB::table('users')->orderBy('id')->value('id');
        if ($firstUserId === null) {
            $report['blockers'][] = 'No user exists to attribute the import to.';

            return null;
        }

        return (int) $firstUserId;
    }

    /**
     * @return Collection<int, Sector>
     */
    private function findLiveSectorsByName(string $name): Collection
    {
        return Sector::query()
            ->whereRaw('LOWER(TRIM(name)) = ?', [mb_strtolower(trim($name))])
            ->orderBy('id')
            ->get();
    }

    /**
     * @return array{0: ?Category, 1: ?string}
     */
    private function locateCategory(string $name, int $companyId): array
    {
        $candidates = Category::query()
            ->whereRaw('LOWER(TRIM(name)) = ?', [mb_strtolower($name)])
            ->where('companyId', $companyId)
            ->orderBy('id')
            ->get();

        if ($candidates->isEmpty()) {
            return [null, null];
        }

        if ($candidates->count() > 1) {
            return [
                $candidates->first(),
                sprintf(
                    '%d live categories are named "%s" for company %d; using the lowest id #%d.',
                    $candidates->count(),
                    $name,
                    $companyId,
                    (int) $candidates->first()->id
                ),
            ];
        }

        return [$candidates->first(), null];
    }

    // ------------------------------------------------------------------
    // Product resolution (read-only)
    // ------------------------------------------------------------------

    /**
     * @param  list<array{code:string,name:string,good_qty:float,used_qty:float,total_qty:float,unit:string,source_rows:int}>  $rows
     * @param  list<string>  $warnings
     * @return array{rows:list<array<string, mixed>>,counts:array{matched:int,created:int,restored:int,missing:int}}
     */
    private function resolveRows(array $rows, string $sheet, ?int $companyId, ?Sector $sector, array &$warnings): array
    {
        $counts = ['matched' => 0, 'created' => 0, 'restored' => 0, 'missing' => 0];

        $liveByCode = [];
        $liveByName = [];
        $trashedByCode = [];
        $trashedByName = [];
        $stockPresence = [];
        $liveProducts = collect();

        if ($companyId !== null) {
            $codeKeys = [];
            $nameKeys = [];
            $rawNameKeys = [];
            foreach ($rows as $row) {
                if (trim($row['code']) !== '') {
                    $codeKeys[] = strtoupper(trim($row['code']));
                }
                $nameKeys[] = $this->normalizeNameKey($row['name']);
                $rawNameKeys[] = mb_strtolower(trim($row['name']));
            }

            $liveProducts = $this->loadProductsByKeys($codeKeys, $nameKeys, $companyId, false);
            foreach ($liveProducts as $product) {
                $this->indexProduct($product, $liveByCode, $liveByName);
            }
            foreach ($this->loadProductsByKeys($codeKeys, $rawNameKeys, $companyId, true) as $product) {
                $this->indexProduct($product, $trashedByCode, $trashedByName);
            }

            $allProductIds = [];
            foreach ([$liveByCode, $liveByName, $trashedByCode, $trashedByName] as $index) {
                foreach ($index as $bucket) {
                    foreach ($bucket as $product) {
                        $allProductIds[(int) $product->id] = true;
                    }
                }
            }

            $stockPresence = $this->sectorStockPresence($sector?->id, array_keys($allProductIds));
        }

        $resolved = [];

        foreach ($rows as $row) {
            $entry = $row;
            $entry['sheet'] = $sheet;
            $entry['product'] = null;
            $entry['product_id'] = null;
            $entry['sector'] = $sector;
            $entry['sector_id'] = $sector?->id;
            $entry['action'] = 'create';

            $codeKey = strtoupper(trim($row['code']));
            $nameKey = $this->normalizeNameKey($row['name']);

            $product = null;
            $action = 'create';

            if ($companyId !== null) {
                if ($codeKey !== '' && isset($liveByCode[$codeKey])) {
                    $product = $this->pickCandidate(
                        $liveByCode[$codeKey],
                        $row['name'],
                        $sheet,
                        'code "'.$row['code'].'"',
                        $stockPresence,
                        $warnings
                    );
                }

                if ($product === null) {
                    $nameCandidates = $liveByName[$nameKey] ?? [];
                    if (count($nameCandidates) === 1) {
                        $product = $nameCandidates[0];
                    } elseif (count($nameCandidates) > 1) {
                        $product = $this->pickCandidate(
                            $nameCandidates,
                            $row['name'],
                            $sheet,
                            'name "'.$row['name'].'"',
                            $stockPresence,
                            $warnings
                        );
                    }
                }

                if ($product === null) {
                    $prefixCandidates = $this->prefixNameCandidates($liveProducts, $row['name']);
                    if ($prefixCandidates !== []) {
                        $product = $this->pickPrefixCandidate(
                            $prefixCandidates,
                            $row['name'],
                            $sheet,
                            $stockPresence,
                            $warnings
                        );
                    }
                }

                if ($product === null) {
                    $trashedCandidates = [];
                    if ($codeKey !== '' && isset($trashedByCode[$codeKey])) {
                        $trashedCandidates = $trashedByCode[$codeKey];
                    } elseif (isset($trashedByName[$nameKey])) {
                        $trashedCandidates = $trashedByName[$nameKey];
                    }

                    if (count($trashedCandidates) === 1) {
                        $product = $trashedCandidates[0];
                        $action = 'restore';
                    } elseif (count($trashedCandidates) > 1) {
                        $product = $this->pickCandidate(
                            $trashedCandidates,
                            $row['name'],
                            $sheet,
                            'soft-deleted code "'.$row['code'].'" / name "'.$row['name'].'"',
                            $stockPresence,
                            $warnings
                        );
                        $action = 'restore';
                    }
                }
            }

            if ($product !== null) {
                if ($action === 'create') {
                    $action = 'match';
                }
                $entry['product'] = $product;
                $entry['product_id'] = (int) $product->id;
            }

            $entry['action'] = $action;
            $counts[$action === 'match' ? 'matched' : ($action === 'restore' ? 'restored' : 'created')]++;

            if ($action === 'create') {
                $counts['missing']++;
            }

            $resolved[] = $entry;
        }

        return ['rows' => $resolved, 'counts' => $counts];
    }

    /**
     * @param  array<string, list<Product>>  $byCode
     * @param  array<string, list<Product>>  $byName
     */
    private function indexProduct(Product $product, array &$byCode, array &$byName): void
    {
        $code = trim((string) ($product->oldProductId ?? ''));
        if ($code !== '') {
            $byCode[strtoupper($code)][] = $product;
        }

        $byName[$this->normalizeNameKey((string) $product->productName)][] = $product;
    }

    /**
     * @param  list<string>  $codeKeys
     * @param  list<string>  $nameKeys
     * @return Collection<int, Product>
     */
    private function loadProductsByKeys(array $codeKeys, array $nameKeys, int $companyId, bool $trashed): Collection
    {
        $base = $trashed ? Product::onlyTrashed() : Product::query();
        $columns = ['id', 'productId', 'productName', 'oldProductId', 'categoryId', 'unitId', 'basePrice', 'companyId', 'status', 'deleted_at'];

        if (! $trashed) {
            // Prefix/normalized name matching needs the whole live catalog,
            // not only the rows whose SQL name matches the sheet exactly.
            return Product::query()
                ->where('companyId', $companyId)
                ->get($columns);
        }

        $products = collect();

        $codeKeys = array_values(array_unique(array_filter(
            array_map(static fn ($key): string => strtoupper(trim((string) $key)), $codeKeys),
            static fn (string $key): bool => $key !== ''
        )));

        foreach (array_chunk($codeKeys, self::ID_CHUNK) as $chunk) {
            $products = $products->merge(
                (clone $base)
                    ->where('companyId', $companyId)
                    ->whereNotNull('oldProductId')
                    ->whereRaw('UPPER(TRIM("oldProductId")) IN ('.$this->placeholders($chunk).')', $chunk)
                    ->get($columns)
            );
        }

        $nameKeys = array_values(array_unique(array_filter(
            array_map(static fn ($key): string => mb_strtolower(trim((string) $key)), $nameKeys),
            static fn (string $key): bool => $key !== ''
        )));

        foreach (array_chunk($nameKeys, self::ID_CHUNK) as $chunk) {
            $products = $products->merge(
                (clone $base)
                    ->where('companyId', $companyId)
                    ->whereRaw('LOWER(TRIM("productName")) IN ('.$this->placeholders($chunk).')', $chunk)
                    ->get($columns)
            );
        }

        return $products->unique('id')->values();
    }

    /**
     * @param  list<Product>  $candidates
     * @param  array<int, bool>  $stockPresence
     * @param  list<string>  $warnings
     */
    private function pickCandidate(
        array $candidates,
        string $name,
        string $sheet,
        string $scope,
        array $stockPresence,
        array &$warnings
    ): Product {
        $candidates = array_values($candidates);

        if (count($candidates) === 1) {
            return $candidates[0];
        }

        $withCode = array_values(array_filter(
            $candidates,
            static fn (Product $product): bool => trim((string) ($product->oldProductId ?? '')) !== ''
        ));

        if (count($withCode) === 1) {
            $warnings[] = sprintf(
                '%s: %s matched %d products for "%s"; using the code-bearing master #%d "%s".',
                $sheet,
                $scope,
                count($candidates),
                $name,
                (int) $withCode[0]->id,
                (string) $withCode[0]->productName
            );

            return $withCode[0];
        }

        $nameKey = $this->normalizeNameKey($name);
        $nameMatches = array_values(array_filter(
            $candidates,
            fn (Product $product): bool => $this->normalizeNameKey((string) $product->productName) === $nameKey
        ));

        if (count($nameMatches) === 1) {
            $warnings[] = sprintf(
                '%s: %s matched %d products for "%s"; using the exact name match #%d.',
                $sheet,
                $scope,
                count($candidates),
                $name,
                (int) $nameMatches[0]->id
            );

            return $nameMatches[0];
        }

        $pool = $nameMatches !== [] ? $nameMatches : $candidates;
        $withStock = array_values(array_filter(
            $pool,
            static fn (Product $product): bool => isset($stockPresence[(int) $product->id])
        ));

        $pool = $withStock !== [] ? $withStock : $pool;
        usort($pool, static fn (Product $a, Product $b): int => $a->id <=> $b->id);

        $warnings[] = sprintf(
            '%s: %s is ambiguous for "%s" (%d candidates); using the lowest id #%d "%s".',
            $sheet,
            $scope,
            $name,
            count($candidates),
            (int) $pool[0]->id,
            (string) $pool[0]->productName
        );

        return $pool[0];
    }

    /**
     * Name comparison key: lowercase alphanumerics only, so "80w 90",
     * "80w90", "(gear Box)" and "gear Box" compare equally.
     */
    private function normalizeNameKey(string $name): string
    {
        $lower = mb_strtolower(trim($name));

        return preg_replace('/[^a-z0-9]+/u', '', $lower) ?? $lower;
    }

    /**
     * @param  Collection<int, Product>  $products
     * @return list<Product>
     */
    private function prefixNameCandidates(Collection $products, string $name): array
    {
        $nameKey = $this->normalizeNameKey($name);
        if (strlen($nameKey) < 8) {
            return [];
        }

        $matches = [];
        foreach ($products as $product) {
            $candidateKey = $this->normalizeNameKey((string) $product->productName);
            if ($this->isNamePrefixMatch($nameKey, $candidateKey)) {
                $matches[] = $product;
            }
        }

        return $matches;
    }

    private function isNamePrefixMatch(string $a, string $b): bool
    {
        if ($a === '' || $b === '') {
            return false;
        }

        $shorter = strlen($a) <= strlen($b) ? $a : $b;
        $longer = $shorter === $a ? $b : $a;

        return strlen($shorter) >= 8 && str_starts_with($longer, $shorter);
    }

    /**
     * Prefer the most specific (longest normalized) prefix candidate, then
     * fall back to the normal code/name/stock rules.
     *
     * @param  list<Product>  $candidates
     * @param  array<int, bool>  $stockPresence
     * @param  list<string>  $warnings
     */
    private function pickPrefixCandidate(
        array $candidates,
        string $name,
        string $sheet,
        array $stockPresence,
        array &$warnings
    ): Product {
        $candidates = array_values($candidates);

        usort($candidates, function (Product $a, Product $b): int {
            $aLen = strlen($this->normalizeNameKey((string) $a->productName));
            $bLen = strlen($this->normalizeNameKey((string) $b->productName));

            if ($aLen === $bLen) {
                return (int) $a->id <=> (int) $b->id;
            }

            return $bLen <=> $aLen;
        });

        $longest = strlen($this->normalizeNameKey((string) $candidates[0]->productName));
        $top = array_values(array_filter(
            $candidates,
            fn (Product $product): bool => strlen($this->normalizeNameKey((string) $product->productName)) === $longest
        ));

        $warnings[] = sprintf(
            '%s: name "%s" prefix-matched %d product(s); using #%d "%s".',
            $sheet,
            $name,
            count($candidates),
            (int) $top[0]->id,
            (string) $top[0]->productName
        );

        return $this->pickCandidate($top, $name, $sheet, 'name prefix "'.$name.'"', $stockPresence, $warnings);
    }

    /**
     * Products already holding good/available stock in the target sector are
     * the better candidate when a code/name hits several products.
     *
     * @param  list<int>  $productIds
     * @return array<int, bool>
     */
    private function sectorStockPresence(?int $sectorId, array $productIds): array
    {
        if ($sectorId === null || $productIds === []) {
            return [];
        }

        $presence = [];
        foreach (array_chunk($productIds, self::ID_CHUNK) as $chunk) {
            $ids = Stock::query()
                ->where('sectorId', $sectorId)
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->whereIn('productId', $chunk)
                ->pluck('productId')
                ->all();

            foreach ($ids as $id) {
                $presence[(int) $id] = true;
            }
        }

        return $presence;
    }

    // ------------------------------------------------------------------
    // Pair planning and guards
    // ------------------------------------------------------------------

    /**
     * @param  list<array<string, mixed>>  $rows
     * @return array<string, array<string, mixed>>
     */
    private function buildPairs(array $rows): array
    {
        $pairs = [];

        foreach ($rows as $row) {
            $productId = $row['product_id'] !== null ? (int) $row['product_id'] : null;
            $sectorId = $row['sector_id'] !== null ? (int) $row['sector_id'] : null;

            $key = ($productId !== null && $sectorId !== null)
                ? $productId.':'.$sectorId
                : 'row:'.$row['sheet'].':'.$row['code'].':'.$row['name'];

            if (! isset($pairs[$key])) {
                $pairs[$key] = [
                    'key' => $key,
                    'product_id' => $productId,
                    'sector_id' => $sectorId,
                    'product' => $row['product'],
                    'sector' => $row['sector'],
                    'sheet' => $row['sheet'],
                    'target_good' => 0.0,
                    'target_used' => 0.0,
                    'pre_good' => 0.0,
                    'pre_used' => 0.0,
                    'extra_good' => [],
                    'has_import_custody' => false,
                    'soft_deleted_canonical' => false,
                    'preserve_used' => false,
                    'consolidate_duplicates' => false,
                    'duplicate_stocks' => [],
                    'skip_reason' => null,
                    'rows' => [],
                ];
            }

            $pairs[$key]['target_good'] = round($pairs[$key]['target_good'] + (float) $row['good_qty'], 4);
            $pairs[$key]['target_used'] = round($pairs[$key]['target_used'] + (float) $row['used_qty'], 4);
            $pairs[$key]['rows'][] = $row;
        }

        return $pairs;
    }

    /**
     * Loads every live stock row / reservation / custody assignment the pairs
     * touch, in a handful of chunked queries.
     *
     * @param  array<string, array<string, mixed>>  $pairs
     * @return array{stocks:array<string, array{good:list<Stock>,used:list<Stock>}>,reservations:array<int, list<int>>,custody:array<string, list<StockCustodyAssignment>>,import_custody:array<string, bool>,soft_deleted_canonical:array<string, bool>}
     */
    private function loadStockState(array $pairs): array
    {
        $state = [
            'stocks' => [],
            'reservations' => [],
            'custody' => [],
            'import_custody' => [],
            'soft_deleted_canonical' => [],
        ];

        $productIds = [];
        $sectorIds = [];
        foreach ($pairs as $pair) {
            if ($pair['product_id'] === null || $pair['sector_id'] === null) {
                continue;
            }
            $productIds[(int) $pair['product_id']] = true;
            $sectorIds[(int) $pair['sector_id']] = true;
        }

        $productIds = array_keys($productIds);
        $sectorIds = array_keys($sectorIds);

        if ($productIds === [] || $sectorIds === []) {
            return $state;
        }

        $stockIds = [];

        foreach (array_chunk($productIds, self::ID_CHUNK) as $chunk) {
            foreach (Stock::query()->whereIn('productId', $chunk)->whereIn('sectorId', $sectorIds)->get() as $stock) {
                $key = $this->pairKey((int) $stock->productId, (int) $stock->sectorId);
                if (! isset($state['stocks'][$key])) {
                    $state['stocks'][$key] = ['good' => [], 'used' => []];
                }

                $condition = (string) $stock->stockCondition;
                $pool = (string) $stock->stockPool;

                if ($condition === Stock::CONDITION_GOOD && $pool === Stock::POOL_AVAILABLE) {
                    $state['stocks'][$key]['good'][] = $stock;
                } elseif ($condition === Stock::CONDITION_USED && $pool === Stock::POOL_IN_CUSTODY) {
                    $state['stocks'][$key]['used'][] = $stock;
                }

                $stockIds[(int) $stock->id] = true;
            }

            $assignments = StockCustodyAssignment::query()
                ->whereIn('productId', $chunk)
                ->whereIn('sectorId', $sectorIds)
                ->where('stockCondition', Stock::CONDITION_USED)
                ->whereIn('status', ['active', 'partially_returned'])
                ->get();

            foreach ($assignments as $assignment) {
                $key = $this->pairKey((int) $assignment->productId, (int) $assignment->sectorId);
                $state['custody'][$key][] = $assignment;
                if ((string) $assignment->sourceDocumentType === self::CUSTODY_SOURCE) {
                    $state['import_custody'][$key] = true;
                }
            }

            $trashedCanonical = Stock::onlyTrashed()
                ->whereIn('productId', $chunk)
                ->whereIn('sectorId', $sectorIds)
                ->whereNull('batchNo')
                ->whereNull('lotNo')
                ->where(function ($query): void {
                    $query->where(function ($validGood): void {
                        $validGood->where('stockCondition', Stock::CONDITION_GOOD)
                            ->where('stockPool', Stock::POOL_AVAILABLE);
                    })->orWhere(function ($validUsed): void {
                        $validUsed->where('stockCondition', Stock::CONDITION_USED)
                            ->where('stockPool', Stock::POOL_IN_CUSTODY);
                    });
                })
                ->get();

            if ($trashedCanonical->isNotEmpty()) {
                $liveCanonical = Stock::query()
                    ->whereIn('productId', $trashedCanonical->pluck('productId')->unique()->values())
                    ->whereIn('sectorId', $sectorIds)
                    ->whereNull('batchNo')
                    ->whereNull('lotNo')
                    ->get(['productId', 'sectorId', 'stockCondition', 'stockPool'])
                    ->map(static fn (Stock $stock): string => $stock->productId.':'.$stock->sectorId.':'.$stock->stockCondition.':'.$stock->stockPool)
                    ->all();

                foreach ($trashedCanonical as $stock) {
                    $identity = $stock->productId.':'.$stock->sectorId.':'.$stock->stockCondition.':'.$stock->stockPool;
                    if (! in_array($identity, $liveCanonical, true)) {
                        $state['soft_deleted_canonical'][$this->pairKey((int) $stock->productId, (int) $stock->sectorId)] = true;
                    }
                }
            }
        }

        if (Schema::hasTable('stock_reservations')) {
            foreach (array_chunk(array_keys($stockIds), self::ID_CHUNK) as $chunk) {
                $reservations = DB::table('stock_reservations')
                    ->whereIn('stockId', $chunk)
                    ->whereNull('deleted_at')
                    ->whereIn('status', ['active', 'partially_issued'])
                    ->where(function ($query): void {
                        $query->whereNull('expiresAt')->orWhere('expiresAt', '>=', now());
                    })
                    ->select('id', 'stockId')
                    ->get();

                foreach ($reservations as $reservation) {
                    $state['reservations'][(int) $reservation->stockId][] = (int) $reservation->id;
                }
            }
        }

        return $state;
    }

    /**
     * @param  array<string, array<string, mixed>>  $pairs
     * @param  array<string, mixed>  $stockState
     * @param  array<string, mixed>  $report
     */
    private function guardPairs(array &$pairs, array $stockState, array &$report): void
    {
        foreach ($pairs as &$pair) {
            if ($pair['product_id'] === null || $pair['sector_id'] === null) {
                continue;
            }

            $key = (string) $pair['key'];
            $good = $stockState['stocks'][$key]['good'] ?? [];
            $used = $stockState['stocks'][$key]['used'] ?? [];

            $pair['pre_good'] = $this->sumQuantity($good);
            $pair['pre_used'] = $this->sumQuantity($used);
            $pair['has_import_custody'] = isset($stockState['import_custody'][$key]);
            $pair['soft_deleted_canonical'] = isset($stockState['soft_deleted_canonical'][$key]);

            $extraGood = [];
            foreach ($good as $stock) {
                if (
                    (! $this->isBlank($stock->batchNo) || ! $this->isBlank($stock->lotNo))
                    && (float) $stock->quantity > self::TOLERANCE
                ) {
                    $extraGood[] = $stock;
                }
            }
            $pair['extra_good'] = $extraGood;

            $label = $this->pairLabel($pair);

            $canonicalGood = array_filter(
                $good,
                fn (Stock $stock): bool => $this->isBlank($stock->batchNo) && $this->isBlank($stock->lotNo)
            );
            $preserveUsed = false;
            $preserveReasons = [];
            $sheetUsed = (float) $pair['target_used'];

            if (count($canonicalGood) > 1) {
                $duplicates = array_values($canonicalGood);
                $pair['consolidate_duplicates'] = true;
                $pair['duplicate_stocks'] = $duplicates;
                $report['warnings'][] = sprintf(
                    '%s has %d live good/available rows without batch/lot; will consolidate them into the lowest id #%d.',
                    $label,
                    count($duplicates),
                    (int) $duplicates[0]->id
                );
            }

            $canonicalUsed = array_filter(
                $used,
                fn (Stock $stock): bool => $this->isBlank($stock->batchNo) && $this->isBlank($stock->lotNo)
            );
            if (count($canonicalUsed) > 1) {
                $preserveUsed = true;
                $preserveReasons[] = sprintf('%d used rows without batch/lot', count($canonicalUsed));
            }

            $extraUsedWithQty = array_filter(
                $used,
                fn (Stock $stock): bool => (! $this->isBlank($stock->batchNo) || ! $this->isBlank($stock->lotNo))
                    && (float) $stock->quantity > self::TOLERANCE
            );
            if ($extraUsedWithQty !== []) {
                $preserveUsed = true;
                $preserveReasons[] = sprintf(
                    '%d used batch row(s) with quantity %s',
                    count($extraUsedWithQty),
                    $this->formatQty($this->sumQuantity(array_values($extraUsedWithQty)))
                );
            }

            $reserved = array_filter($good, fn (Stock $stock): bool => (float) $stock->reservedQty > 0);
            if ($reserved !== []) {
                $report['blockers'][] = sprintf(
                    '%s keeps reserved quantity on stock row(s) #%s.',
                    $label,
                    implode(', #', array_map(static fn (Stock $stock): int => (int) $stock->id, array_values($reserved)))
                );
            }

            $serialised = array_filter($good, fn (Stock $stock): bool => ! $this->isBlank($stock->serialNo));
            if ($serialised !== []) {
                $report['blockers'][] = sprintf(
                    '%s keeps serial numbers on stock row(s) #%s.',
                    $label,
                    implode(', #', array_map(static fn (Stock $stock): int => (int) $stock->id, array_values($serialised)))
                );
            }

            $reservationIds = [];
            foreach (array_merge($good, $used) as $stock) {
                foreach ($stockState['reservations'][(int) $stock->id] ?? [] as $reservationId) {
                    $reservationIds[$reservationId] = true;
                }
            }
            if ($reservationIds !== []) {
                $report['blockers'][] = sprintf(
                    '%s is referenced by %d active stock reservation(s) (#%s).',
                    $label,
                    count($reservationIds),
                    implode(', #', array_keys($reservationIds))
                );
            }

            $foreignCustody = array_filter(
                $stockState['custody'][$key] ?? [],
                static fn (StockCustodyAssignment $assignment): bool => (string) ($assignment->sourceDocumentType ?? '') !== self::CUSTODY_SOURCE
            );
            if ($foreignCustody !== []) {
                $preserveUsed = true;
                $preserveReasons[] = sprintf(
                    '%d active custody assignment(s) not created by a sector stock import (#%s)',
                    count($foreignCustody),
                    implode(', #', array_map(static fn (StockCustodyAssignment $a): int => (int) $a->id, array_values($foreignCustody)))
                );
            }

            if ($preserveUsed) {
                $pair['preserve_used'] = true;
                $pair['target_used'] = $pair['pre_used'];
                $report['warnings'][] = sprintf(
                    '%s: used stock preserved at %s (sheet says %s) because %s.',
                    $label,
                    $this->formatQty($pair['pre_used']),
                    $this->formatQty($sheetUsed),
                    implode('; ', $preserveReasons)
                );
            }
        }

        unset($pair);
    }

    /**
     * Open documents that would post against the stock rows being replaced.
     *
     * @param  array<string, array<string, mixed>>  $pairs
     * @param  array<string, mixed>  $report
     */
    private function guardOpenDocuments(array &$pairs, array &$report): void
    {
        $targets = [];

        foreach ($pairs as $pair) {
            if ($pair['sector_id'] === null || $pair['product_id'] === null) {
                continue;
            }

            $sectorId = (int) $pair['sector_id'];
            if (! isset($targets[$sectorId])) {
                $targets[$sectorId] = [
                    'name' => (string) ($pair['sector']?->name ?? ('#'.$sectorId)),
                    'product_ids' => [],
                ];
            }

            $targets[$sectorId]['product_ids'][(int) $pair['product_id']] = true;
        }

        $messages = [];
        $affected = [];

        foreach ($targets as $sectorId => $target) {
            $productIds = array_keys($target['product_ids']);

            foreach (array_chunk($productIds, self::ID_CHUNK) as $chunk) {
                $affectedIds = $this->openDocumentProductIds((int) $sectorId, $chunk);
                if ($affectedIds === []) {
                    continue;
                }

                foreach ($affectedIds as $affectedId) {
                    $affected[(int) $affectedId] = true;
                }

                foreach ($this->openDocumentBlockers((int) $sectorId, $target['name'], $affectedIds) as $message) {
                    $messages[$message] = true;
                }
            }
        }

        foreach (array_keys($messages) as $message) {
            $report['warnings'][] = $message;
        }

        if ($affected === []) {
            return;
        }

        foreach ($pairs as &$pair) {
            if ($pair['product_id'] === null || ! isset($affected[(int) $pair['product_id']])) {
                continue;
            }

            $pair['skip_reason'] = 'open_documents';
            $pair['target_good'] = $pair['pre_good'];
            $pair['target_used'] = $pair['pre_used'];
            $report['warnings'][] = sprintf(
                '%s skipped: open documents above; the sheet value for this pair was not applied.',
                $this->pairLabel($pair)
            );
        }

        unset($pair);
    }

    /**
     * Product ids in the target sector with an open document that could post
     * against the stock being replaced. Mirrors openDocumentBlockers().
     *
     * @param  list<int>  $productIds
     * @return list<int>
     */
    private function openDocumentProductIds(int $sectorId, array $productIds): array
    {
        $queries = [];

        if (Schema::hasTable('stock_transfers') && Schema::hasTable('stock_transfer_items')) {
            $queries[] = DB::table('stock_transfers as st')
                ->join('stock_transfer_items as sti', 'sti.transferId', '=', 'st.id')
                ->where(function ($query) use ($sectorId): void {
                    $query->where('st.fromSectorId', $sectorId)->orWhere('st.toSectorId', $sectorId);
                })
                ->whereNull('st.deleted_at')
                ->whereNotIn('st.status', ['received', 'completed', 'cancelled'])
                ->whereIn('sti.productId', $productIds)
                ->select('sti.productId as productId');
        }

        if (Schema::hasTable('stock_receives') && Schema::hasTable('stock_transfers') && Schema::hasTable('stock_transfer_items')) {
            $queries[] = DB::table('stock_receives as sr')
                ->join('stock_transfers as st', 'st.id', '=', 'sr.transferId')
                ->join('stock_transfer_items as sti', 'sti.transferId', '=', 'st.id')
                ->where('st.toSectorId', $sectorId)
                ->whereIn('sr.status', ['draft', 'pending'])
                ->whereNull('sr.deleted_at')
                ->whereIn('sti.productId', $productIds)
                ->select('sti.productId as productId');
        }

        if (Schema::hasTable('material_issues') && Schema::hasTable('material_issue_items')) {
            $queries[] = DB::table('material_issues as mi')
                ->join('material_issue_items as mii', 'mii.issueId', '=', 'mi.id')
                ->where('mi.sectorId', $sectorId)
                ->whereIn('mi.status', ['approved', 'partially_issued'])
                ->whereNull('mi.deleted_at')
                ->whereIn('mii.productId', $productIds)
                ->select('mii.productId as productId');
        }

        if (Schema::hasTable('goods_receive_notes') && Schema::hasTable('grn_items')) {
            $queries[] = DB::table('grn_items as gi')
                ->join('goods_receive_notes as grn', 'grn.id', '=', 'gi.grnId')
                ->where('grn.sectorId', $sectorId)
                ->whereNull('grn.deleted_at')
                ->where('grn.status', '!=', 'cancelled')
                ->whereRaw('gi."receivedQty" > COALESCE(gi."stockPostedQty", 0)')
                ->whereIn('gi.productId', $productIds)
                ->select('gi.productId as productId');
        }

        if (Schema::hasTable('work_order_stocks')) {
            $queries[] = DB::table('work_order_stocks')
                ->where('sectorId', $sectorId)
                ->whereIn('productId', $productIds)
                ->whereRaw('("quantity" - "consumedQty" - "returnedQty") > 0')
                ->select('productId');
        }

        if (Schema::hasTable('quarantine_items') && Schema::hasTable('quarantine_entries')) {
            $queries[] = DB::table('quarantine_items as qi')
                ->join('quarantine_entries as qe', 'qe.id', '=', 'qi.quarantineEntryId')
                ->where('qe.sectorId', $sectorId)
                ->whereNull('qe.deleted_at')
                ->whereNotIn('qe.status', ['closed', 'cancelled'])
                ->where('qi.decision', 'pending')
                ->whereIn('qi.productId', $productIds)
                ->select('qi.productId as productId');
        }

        if (Schema::hasTable('qc_failed_items')) {
            $queries[] = DB::table('qc_failed_items')
                ->where('sectorId', $sectorId)
                ->whereIn('productId', $productIds)
                ->whereNotIn('status', ['returned', 'resolved'])
                ->select('productId');
        }

        if (Schema::hasTable('cycle_counts')) {
            $queries[] = DB::table('cycle_counts')
                ->where('sectorId', $sectorId)
                ->whereIn('productId', $productIds)
                ->whereIn('status', ['pending', 'recount_required'])
                ->select('productId');
        }

        if (Schema::hasTable('wastage_items') && Schema::hasTable('wastages')) {
            $queries[] = DB::table('wastage_items as wi')
                ->join('wastages as w', 'w.id', '=', 'wi.wastageId')
                ->where('w.sectorId', $sectorId)
                ->whereNull('w.deleted_at')
                ->whereNotIn('w.status', ['disposed', 'cancelled'])
                ->whereIn('wi.productId', $productIds)
                ->select('wi.productId as productId');
        }

        if (Schema::hasTable('count_adjustment_items') && Schema::hasTable('count_adjustments')) {
            $queries[] = DB::table('count_adjustment_items as cai')
                ->join('count_adjustments as ca', 'ca.id', '=', 'cai.adjustmentId')
                ->where('ca.sectorId', $sectorId)
                ->whereNull('ca.deleted_at')
                ->whereNotIn('ca.status', ['posted', 'cancelled'])
                ->whereIn('cai.productId', $productIds)
                ->select('cai.productId as productId');
        }

        if ($queries === []) {
            return [];
        }

        $union = array_shift($queries);
        foreach ($queries as $query) {
            $union->union($query);
        }

        return $union->get()
            ->pluck('productId')
            ->map(static fn ($id): int => (int) $id)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * @param  list<int>  $productIds
     * @return list<string>
     */
    private function openDocumentBlockers(int $sectorId, string $sectorName, array $productIds): array
    {
        $blockers = [];
        $sectorLabel = sprintf('sector #%d "%s"', $sectorId, $sectorName);

        if (Schema::hasTable('stock_transfers') && Schema::hasTable('stock_transfer_items')) {
            $documents = DB::table('stock_transfers as st')
                ->join('stock_transfer_items as sti', 'sti.transferId', '=', 'st.id')
                ->where(function ($query) use ($sectorId): void {
                    $query->where('st.fromSectorId', $sectorId)->orWhere('st.toSectorId', $sectorId);
                })
                ->whereNull('st.deleted_at')
                ->whereNotIn('st.status', ['received', 'completed', 'cancelled'])
                ->whereIn('sti.productId', $productIds)
                ->select('st.id', 'st.transferNo', 'st.status')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d open stock transfer(s) cover product(s) in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'transferNo')
                );
            }
        }

        if (Schema::hasTable('stock_receives') && Schema::hasTable('stock_transfers') && Schema::hasTable('stock_transfer_items')) {
            $documents = DB::table('stock_receives as sr')
                ->join('stock_transfers as st', 'st.id', '=', 'sr.transferId')
                ->join('stock_transfer_items as sti', 'sti.transferId', '=', 'st.id')
                ->where('st.toSectorId', $sectorId)
                ->whereIn('sr.status', ['draft', 'pending'])
                ->whereNull('sr.deleted_at')
                ->whereIn('sti.productId', $productIds)
                ->select('sr.id', 'sr.invoiceNo', 'sr.status')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d draft/pending stock receive(s) target product(s) in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'invoiceNo', 'id')
                );
            }
        }

        if (Schema::hasTable('material_issues') && Schema::hasTable('material_issue_items')) {
            $documents = DB::table('material_issues as mi')
                ->join('material_issue_items as mii', 'mii.issueId', '=', 'mi.id')
                ->where('mi.sectorId', $sectorId)
                ->whereIn('mi.status', ['approved', 'partially_issued'])
                ->whereNull('mi.deleted_at')
                ->whereIn('mii.productId', $productIds)
                ->select('mi.id', 'mi.issueNo', 'mi.status')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d approved material issue(s) cover product(s) in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'issueNo')
                );
            }
        }

        if (Schema::hasTable('goods_receive_notes') && Schema::hasTable('grn_items')) {
            $documents = DB::table('grn_items as gi')
                ->join('goods_receive_notes as grn', 'grn.id', '=', 'gi.grnId')
                ->where('grn.sectorId', $sectorId)
                ->whereNull('grn.deleted_at')
                ->where('grn.status', '!=', 'cancelled')
                ->whereRaw('gi."receivedQty" > COALESCE(gi."stockPostedQty", 0)')
                ->whereIn('gi.productId', $productIds)
                ->select('grn.id', 'grn.grnNo', 'grn.status')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d goods receive note(s) still hold unposted quantity for product(s) in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'grnNo')
                );
            }
        }

        if (Schema::hasTable('work_order_stocks')) {
            $documents = DB::table('work_order_stocks')
                ->where('sectorId', $sectorId)
                ->whereIn('productId', $productIds)
                ->whereRaw('("quantity" - "consumedQty" - "returnedQty") > 0')
                ->select('workOrderId')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d work order stock row(s) still hold unconsumed quantity in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'workOrderId')
                );
            }
        }

        if (Schema::hasTable('quarantine_items') && Schema::hasTable('quarantine_entries')) {
            $documents = DB::table('quarantine_items as qi')
                ->join('quarantine_entries as qe', 'qe.id', '=', 'qi.quarantineEntryId')
                ->where('qe.sectorId', $sectorId)
                ->whereNull('qe.deleted_at')
                ->whereNotIn('qe.status', ['closed', 'cancelled'])
                ->where('qi.decision', 'pending')
                ->whereIn('qi.productId', $productIds)
                ->select('qe.id', 'qe.entryNo', 'qe.status')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d open quarantine entr(y/ies) hold pending product(s) in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'entryNo')
                );
            }
        }

        if (Schema::hasTable('qc_failed_items')) {
            $documents = DB::table('qc_failed_items')
                ->where('sectorId', $sectorId)
                ->whereIn('productId', $productIds)
                ->whereNotIn('status', ['returned', 'resolved'])
                ->select('id')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d open qc failed item(s) reference product(s) in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'id')
                );
            }
        }

        if (Schema::hasTable('cycle_counts')) {
            $documents = DB::table('cycle_counts')
                ->where('sectorId', $sectorId)
                ->whereIn('productId', $productIds)
                ->whereIn('status', ['pending', 'recount_required'])
                ->select('id')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d pending cycle count(s) cover product(s) in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'id')
                );
            }
        }

        if (Schema::hasTable('wastage_items') && Schema::hasTable('wastages')) {
            $documents = DB::table('wastage_items as wi')
                ->join('wastages as w', 'w.id', '=', 'wi.wastageId')
                ->where('w.sectorId', $sectorId)
                ->whereNull('w.deleted_at')
                ->whereNotIn('w.status', ['disposed', 'cancelled'])
                ->whereIn('wi.productId', $productIds)
                ->select('w.id', 'w.wastageNo', 'w.status')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d open wastage(s) cover product(s) in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'wastageNo')
                );
            }
        }

        if (Schema::hasTable('count_adjustment_items') && Schema::hasTable('count_adjustments')) {
            $documents = DB::table('count_adjustment_items as cai')
                ->join('count_adjustments as ca', 'ca.id', '=', 'cai.adjustmentId')
                ->where('ca.sectorId', $sectorId)
                ->whereNull('ca.deleted_at')
                ->whereNotIn('ca.status', ['posted', 'cancelled'])
                ->whereIn('cai.productId', $productIds)
                ->select('ca.id', 'ca.adjustmentNo', 'ca.status')
                ->distinct()
                ->get();

            if ($documents->isNotEmpty()) {
                $blockers[] = sprintf(
                    '%d unposted count adjustment(s) cover product(s) in %s: %s.',
                    $documents->count(),
                    $sectorLabel,
                    $this->describeDocuments($documents, 'adjustmentNo')
                );
            }
        }

        return $blockers;
    }

    /**
     * @param  Collection<int, object>  $documents
     */
    private function describeDocuments(Collection $documents, string $labelColumn, string $fallbackColumn = 'id'): string
    {
        $labels = [];

        foreach ($documents->take(3) as $document) {
            $label = trim((string) ($document->{$labelColumn} ?? ''));
            $labels[] = $label !== '' ? $label : '#'.(string) ($document->{$fallbackColumn} ?? '?');
        }

        $suffix = $documents->count() > 3 ? ', ...' : '';

        return implode(', ', $labels).$suffix;
    }

    /**
     * @param  array<string, array<string, mixed>>  $pairs
     * @param  array<string, mixed>  $report
     */
    private function summarisePairs(array $pairs, array &$report): void
    {
        $count = 0;
        $preGood = 0.0;
        $preUsed = 0.0;
        $targetGood = 0.0;
        $targetUsed = 0.0;
        $skipped = 0;
        $usedPreserved = 0;
        $duplicatesPlanned = 0;

        foreach ($pairs as $pair) {
            if ($pair['product_id'] === null || $pair['sector_id'] === null) {
                continue;
            }

            $count++;
            $preGood += (float) $pair['pre_good'];
            $preUsed += (float) $pair['pre_used'];
            $targetGood += (float) $pair['target_good'];
            $targetUsed += (float) $pair['target_used'];

            if (($pair['skip_reason'] ?? null) !== null) {
                $skipped++;
            }
            if (($pair['preserve_used'] ?? false) === true) {
                $usedPreserved++;
            }
            if (($pair['consolidate_duplicates'] ?? false) === true) {
                $duplicatesPlanned += max(0, count($pair['duplicate_stocks'] ?? []) - 1);
            }
        }

        $report['stock']['pairs'] = $count;
        $report['stock']['skipped'] = $skipped;
        $report['stock']['used_preserved'] = $usedPreserved;
        $report['stock']['duplicates_planned'] = $duplicatesPlanned;
        $report['stock']['pre_good'] = round($preGood, 4);
        $report['stock']['pre_used'] = round($preUsed, 4);
        $report['stock']['target_good'] = round($targetGood, 4);
        $report['stock']['target_used'] = round($targetUsed, 4);
    }

    // ------------------------------------------------------------------
    // Apply
    // ------------------------------------------------------------------

    /**
     * @param  array<string, mixed>  $context
     * @param  array<string, mixed>  $report
     */
    private function ensureFamilySector(array $context, array &$report): Sector
    {
        $companyId = (int) $context['company_id'];
        $userId = (int) $context['user_id'];

        if ($context['family']['sector'] instanceof Sector) {
            /** @var Sector $sector */
            $sector = $context['family']['sector'];

            if ((string) $sector->status !== 'approved') {
                $sector->status = 'approved';
                $sector->save();
                $report['warnings'][] = sprintf(
                    'Family Quarter sector #%d was not approved; set status to approved.',
                    (int) $sector->id
                );
            }

            return $sector;
        }

        if ($context['family']['trashed'] instanceof Sector) {
            /** @var Sector $sector */
            $sector = $context['family']['trashed'];
            $sector->restore();
            $report['family_sector'] = [
                'id' => (int) $sector->id,
                'name' => (string) $sector->name,
                'created' => false,
                'restored' => true,
            ];
            $report['warnings'][] = sprintf('Restored soft-deleted Family Quarter sector #%d.', (int) $sector->id);

            return $sector;
        }

        $attributes = $this->onlyExistingColumns('sectors', [
            'name' => self::FAMILY_SECTOR_NAME,
            'companyId' => $companyId,
            'isFarm' => 0,
            'isSalesPoint' => 0,
            'isMainInventory' => false,
            'status' => 'approved',
            'createdBy' => $userId,
            'approvedBy' => $userId,
        ]);

        $sector = Sector::query()->create($attributes);

        $report['family_sector'] = [
            'id' => (int) $sector->id,
            'name' => (string) $sector->name,
            'created' => true,
            'restored' => false,
        ];
        $report['warnings'][] = sprintf('Created Family Quarter sector #%d.', (int) $sector->id);

        return $sector;
    }

    /**
     * @param  array<string, mixed>  $report
     */
    private function ensureCategory(string $name, int $companyId, int $userId, array &$report, string $key): Category
    {
        $existing = Category::query()
            ->whereRaw('LOWER(TRIM(name)) = ?', [mb_strtolower($name)])
            ->where('companyId', $companyId)
            ->orderBy('id')
            ->first();

        if ($existing !== null) {
            $report['categories'][$key] = ['id' => (int) $existing->id, 'name' => (string) $existing->name];

            return $existing;
        }

        $attributes = $this->onlyExistingColumns('categories', [
            'name' => $name,
            'companyId' => $companyId,
            'status' => 'approved',
            'crBy' => $userId,
            'appBy' => $userId,
        ]);

        $category = Category::query()->create($attributes);

        $report['categories'][$key] = ['id' => (int) $category->id, 'name' => (string) $category->name];
        $report['warnings'][] = sprintf('Created "%s" category #%d for company %d.', $name, (int) $category->id, $companyId);

        return $category;
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @return list<array<string, mixed>>
     */
    private function assignTargetSectors(array $rows, Sector $central, Sector $family): array
    {
        foreach ($rows as $index => $row) {
            $sector = $row['sheet'] === 'transport' ? $central : $family;

            $rows[$index]['sector'] = $sector;
            $rows[$index]['sector_id'] = (int) $sector->id;
        }

        return $rows;
    }

    /**
     * Creates the products the sheets reference but the database does not have
     * yet and restores the ones that only exist soft-deleted.
     *
     * @param  list<array<string, mixed>>  $rows
     * @param  array<string, mixed>  $report
     * @return list<array<string, mixed>>
     */
    private function ensureProducts(
        array $rows,
        int $companyId,
        int $userId,
        int $transportCategoryId,
        int $familyCategoryId,
        array &$report
    ): array {
        $this->liveUnitIds = Unit::query()->pluck('id')->mapWithKeys(
            static fn ($id): array => [(int) $id => true]
        )->all();

        // The preflight numbers were plans; report what this transaction did.
        $report['products']['created'] = 0;
        $report['products']['restored'] = 0;

        // Two sheet rows can legitimately need the same new product; keep the
        // first one created in this run instead of minting a duplicate.
        $createdByKey = [];

        foreach ($rows as $index => $row) {
            $product = $row['product'];
            $action = (string) $row['action'];

            if ($action === 'restore' && $product instanceof Product) {
                /** @var Product $product */
                $product->restore();
                $this->ensureProductUnit($product, (string) $row['unit'], $companyId, $userId, $report['warnings']);
                $rows[$index]['product'] = $product;
                $rows[$index]['product_id'] = (int) $product->id;
                $rows[$index]['action'] = 'restored';
                $report['products']['restored']++;
                $report['warnings'][] = sprintf(
                    'Restored soft-deleted product #%d "%s".',
                    (int) $product->id,
                    (string) $product->productName
                );

                continue;
            }

            if ($product instanceof Product) {
                continue;
            }

            $nameKey = 'name:'.mb_strtolower(trim((string) $row['name']));
            $codeKey = 'code:'.strtoupper(trim((string) $row['code']));

            // A coded row is unique by code; only a code-less row may reuse a
            // product created earlier in this run by its name.
            $reused = trim((string) $row['code']) !== ''
                ? ($createdByKey[$codeKey] ?? null)
                : ($createdByKey[$nameKey] ?? null);

            if ($reused instanceof Product) {
                $rows[$index]['product'] = $reused;
                $rows[$index]['product_id'] = (int) $reused->id;
                $rows[$index]['action'] = 'created';

                continue;
            }

            $unitId = $this->resolveUnitId((string) $row['unit'], $companyId, $userId, $report['warnings']);
            $categoryId = $row['sheet'] === 'transport' ? $transportCategoryId : $familyCategoryId;

            $created = $this->createProduct($row, $companyId, $categoryId, $unitId, $userId, $report['warnings']);

            $createdByKey[$nameKey] = $created;
            if (trim((string) $row['code']) !== '') {
                $createdByKey[$codeKey] = $created;
            }

            $rows[$index]['product'] = $created;
            $rows[$index]['product_id'] = (int) $created->id;
            $rows[$index]['action'] = 'created';
            $report['products']['created']++;
        }

        $report['products']['missing'] = 0;

        return $rows;
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  list<string>  $warnings
     */
    private function createProduct(array $row, int $companyId, int $categoryId, int $unitId, int $userId, array &$warnings): Product
    {
        $code = trim((string) $row['code']);

        $attributes = $this->onlyExistingColumns('products', [
            'productName' => (string) $row['name'],
            'companyId' => $companyId,
            'categoryId' => $categoryId,
            'subCategoryId' => null,
            'childCategoryId' => null,
            'brandId' => null,
            'productType' => 'material',
            'basePrice' => 0,
            'status' => 'approved',
            'oldProductId' => $code !== '' ? $code : null,
            'unitId' => $unitId,
            'defaultPurchaseUomId' => $unitId,
            'defaultIssueUomId' => $unitId,
            'defaultTransferUomId' => $unitId,
            'defaultSaleUomId' => $unitId,
            'crBy' => (string) $userId,
            'appBy' => (string) $userId,
            'createdBy' => $userId,
            'approvedBy' => $userId,
        ]);

        /** @var Product $product */
        $product = Product::query()->create($attributes);

        // products.productId is minted from MAX(id) and can collide with a
        // soft-deleted row, so re-mint from the new primary key when it does.
        $collision = Product::withTrashed()
            ->where('productId', $product->productId)
            ->where('id', '!=', $product->id)
            ->exists();

        if ($collision) {
            $product->productId = 'P'.date('y').str_pad((string) $product->id, 4, '0', STR_PAD_LEFT);
            $product->saveQuietly();
            $warnings[] = sprintf(
                'productId collided for product #%d; re-minted as %s.',
                (int) $product->id,
                (string) $product->productId
            );
        }

        ProductAllowedUom::query()->firstOrCreate([
            'productId' => (int) $product->id,
            'unitId' => $unitId,
        ]);

        $warnings[] = sprintf(
            'Created %s product #%d "%s"%s.',
            $row['sheet'] === 'transport' ? 'transport' : 'family',
            (int) $product->id,
            (string) $product->productName,
            $code !== '' ? ' (code '.$code.')' : ''
        );

        return $product;
    }

    /**
     * @param  list<string>  $warnings
     */
    private function ensureProductUnit(Product $product, string $unitName, int $companyId, int $userId, array &$warnings): void
    {
        $currentUnitId = (int) ($product->unitId ?? 0);

        if ($currentUnitId > 0 && isset($this->liveUnitIds[$currentUnitId])) {
            return;
        }

        $unitId = $this->resolveUnitId($unitName, $companyId, $userId, $warnings);
        $product->unitId = $unitId;
        $product->save();

        $warnings[] = sprintf(
            'Product #%d had no live unit; set unit #%d.',
            (int) $product->id,
            $unitId
        );
    }

    /**
     * @param  list<string>  $warnings
     */
    private function resolveUnitId(string $unitName, int $companyId, int $userId, array &$warnings): int
    {
        $name = trim($unitName) !== '' ? trim($unitName) : 'Pcs';
        $cacheKey = mb_strtolower($name);

        if (isset($this->unitCache[$cacheKey])) {
            return $this->unitCache[$cacheKey];
        }

        $unit = Unit::query()
            ->whereRaw('LOWER(TRIM(name)) = ?', [$cacheKey])
            ->where(function ($query) use ($companyId): void {
                $query->where('companyId', $companyId)->orWhereNull('companyId');
            })
            ->orderBy('id')
            ->first();

        if ($unit === null) {
            $unit = Unit::query()->create($this->onlyExistingColumns('units', [
                'name' => $name,
                'companyId' => $companyId,
                'qty' => '1',
                'status' => 'active',
                'crBy' => $userId,
                'appBy' => $userId,
            ]));

            $warnings[] = sprintf('Created unit "%s" #%d.', $name, (int) $unit->id);
        }

        $this->unitCache[$cacheKey] = (int) $unit->id;
        $this->liveUnitIds[(int) $unit->id] = true;

        return (int) $unit->id;
    }

    /**
     * @param  array<string, array<string, mixed>>  $pairs
     * @param  array<string, mixed>  $report
     * @return array<string, bool> pairs deliberately skipped (post-import drift)
     */
    private function applyPairs(
        array &$pairs,
        int $companyId,
        int $userId,
        string $runHash,
        array &$report
    ): array {
        $existingKeys = $this->existingLedgerKeys($runHash);
        $skipped = [];

        foreach ($pairs as &$pair) {
            $product = $pair['product'];
            $sector = $pair['sector'];

            if (! $product instanceof Product || ! $sector instanceof Sector) {
                continue;
            }

            if (($pair['skip_reason'] ?? null) !== null) {
                continue;
            }

            $key = (string) $pair['key'];
            $targetGood = (float) $pair['target_good'];
            $targetUsed = (float) $pair['target_used'];
            $preGoodTotal = (float) $pair['pre_good'];
            $preUsedTotal = (float) $pair['pre_used'];

            $sourceKey = self::LEDGER_SOURCE.':'.$runHash.':'.(int) $sector->id.':'.(int) $product->id;

            if (isset($existingKeys[$sourceKey])) {
                if (
                    abs($preGoodTotal - $targetGood) <= self::TOLERANCE
                    && abs($preUsedTotal - $targetUsed) <= self::TOLERANCE
                ) {
                    $report['stock']['unchanged']++;

                    continue;
                }

                $report['warnings'][] = sprintf(
                    '%s was already imported by this run (%s) and now holds good %s / used %s instead of %s / %s; post-import drift, skipped.',
                    $this->pairLabel($pair),
                    $sourceKey,
                    $this->formatQty($preGoodTotal),
                    $this->formatQty($preUsedTotal),
                    $this->formatQty($targetGood),
                    $this->formatQty($targetUsed)
                );
                $skipped[$key] = true;

                continue;
            }

            $this->restoreCanonicalTrashedStock($product, $sector, $report);

            $extraGood = $pair['extra_good'];
            $needsConsolidation = ($pair['consolidate_duplicates'] ?? false) === true
                && count($pair['duplicate_stocks'] ?? []) > 1;
            $usedSatisfied = ($pair['preserve_used'] ?? false) === true
                || $targetUsed <= self::TOLERANCE
                || (bool) $pair['has_import_custody'];
            $unchanged = ! $needsConsolidation
                && abs($preGoodTotal - $targetGood) <= self::TOLERANCE
                && (($pair['preserve_used'] ?? false) === true
                    || abs($preUsedTotal - $targetUsed) <= self::TOLERANCE)
                && $extraGood === []
                && $usedSatisfied
                && ! (bool) $pair['soft_deleted_canonical'];

            if ($unchanged) {
                $report['stock']['unchanged']++;

                continue;
            }

            if ($needsConsolidation) {
                $this->consolidateCanonicalGoodRows($pair, $report);
            }

            $this->ensureProductUnit($product, $this->pairUnitName($pair), $companyId, $userId, $report['warnings']);

            foreach ($extraGood as $extraStock) {
                /** @var Stock $extraStock */
                $this->syncService->syncGoodOnly(
                    $this->stockService,
                    $product,
                    $sector,
                    $companyId,
                    0.0,
                    self::MOVEMENT_TYPE,
                    $extraStock->batchNo,
                    $extraStock->lotNo,
                    null
                );
            }

            if (($pair['preserve_used'] ?? false) === true) {
                // Real custody exists for this product: only the good stock is
                // authoritative from the sheet, the used/custody side is kept.
                $this->syncService->syncGoodOnly(
                    $this->stockService,
                    $product,
                    $sector,
                    $companyId,
                    $targetGood,
                    self::MOVEMENT_TYPE
                );
            } else {
                $this->syncService->syncStockRow(
                    $this->stockService,
                    $product,
                    $sector,
                    $companyId,
                    $targetGood,
                    $targetUsed,
                    self::MOVEMENT_TYPE
                );
            }

            $delta = $targetGood - $preGoodTotal;

            if (abs($delta) > self::TOLERANCE) {
                $canonicalStockId = Stock::query()
                    ->where('productId', (int) $product->id)
                    ->where('sectorId', (int) $sector->id)
                    ->where('stockCondition', Stock::CONDITION_GOOD)
                    ->where('stockPool', Stock::POOL_AVAILABLE)
                    ->whereNull('batchNo')
                    ->whereNull('lotNo')
                    ->value('id');

                $this->ledgerService->recordTransaction([
                    'referenceNo' => 'TFS-'.substr($runHash, 0, 12).'-'.(int) $sector->id.'-'.(int) $product->id,
                    'sourceKey' => $sourceKey,
                    'productId' => (int) $product->id,
                    'sectorId' => (int) $sector->id,
                    'companyId' => $companyId,
                    'stockId' => $canonicalStockId !== null ? (int) $canonicalStockId : null,
                    'transactionDate' => now(),
                    'transactionType' => $delta > 0 ? 'adjustment_in' : 'adjustment_out',
                    'inQty' => $delta > 0 ? $delta : 0.0,
                    'outQty' => $delta < 0 ? abs($delta) : 0.0,
                    'unitCost' => (float) ($product->basePrice ?? 0),
                    'stockPool' => Stock::POOL_AVAILABLE,
                    'documentType' => self::DOCUMENT_TYPE,
                    'remarks' => sprintf(
                        'Transport/Family stock set (%s): good %s -> %s, used %s -> %s.',
                        $runHash,
                        $this->formatQty($preGoodTotal),
                        $this->formatQty($targetGood),
                        $this->formatQty($preUsedTotal),
                        $this->formatQty($targetUsed)
                    ),
                    'createdBy' => $userId,
                ]);

                $report['stock']['ledger_rows']++;
            }

            $this->valuationService->calculateValuation(
                (int) $product->id,
                (int) $sector->id,
                'weighted_average',
                now()->toDateString()
            );

            $pair['pre_good'] = $targetGood;
            $pair['pre_used'] = $targetUsed;
            $report['stock']['updated']++;
        }

        unset($pair);

        return $skipped;
    }

    /**
     * Merge duplicate canonical good/available rows into the lowest-id row and
     * soft-delete the duplicates. No ledger movement is posted: the total stock
     * does not change, only the rows holding it.
     *
     * @param  array<string, mixed>  $pair
     * @param  array<string, mixed>  $report
     */
    private function consolidateCanonicalGoodRows(array &$pair, array &$report): void
    {
        $rows = $pair['duplicate_stocks'] ?? [];
        if (! is_array($rows) || count($rows) < 2) {
            return;
        }

        usort($rows, static fn (Stock $a, Stock $b): int => (int) $a->id <=> (int) $b->id);
        $canonical = array_shift($rows);

        foreach ($rows as $duplicate) {
            /** @var Stock $duplicate */
            $originalQty = (float) $duplicate->quantity;

            $duplicate->quantity = 0.0;
            $duplicate->reservedQty = 0.0;
            $duplicate->availableQty = 0.0;
            $duplicate->totalValue = 0.0;
            $duplicate->bookValue = 0.0;
            $duplicate->lastMovementType = 'transport_family_stock_dedup';
            $duplicate->lastMovementAt = now();
            $duplicate->save();
            $duplicate->delete();

            $report['stock']['duplicates_consolidated']++;
            $report['warnings'][] = sprintf(
                'Consolidated duplicate canonical stock row #%d (qty %s) into row #%d for product #%d / sector #%d.',
                (int) $duplicate->id,
                $this->formatQty($originalQty),
                (int) $canonical->id,
                (int) $duplicate->productId,
                (int) $duplicate->sectorId
            );
        }

        $pair['duplicate_stocks'] = [$canonical];
        $pair['consolidate_duplicates'] = false;
    }

    /**
     * A soft-deleted canonical row blocks getOrCreateStock() (the unique index
     * is not partial), so bring it back when no live sibling exists.
     *
     * @param  array<string, mixed>  $report
     */
    private function restoreCanonicalTrashedStock(Product $product, Sector $sector, array &$report): void
    {
        $trashed = Stock::onlyTrashed()
            ->where('productId', (int) $product->id)
            ->where('sectorId', (int) $sector->id)
            ->whereNull('batchNo')
            ->whereNull('lotNo')
            ->where(function ($query): void {
                $query->where(function ($validGood): void {
                    $validGood->where('stockCondition', Stock::CONDITION_GOOD)
                        ->where('stockPool', Stock::POOL_AVAILABLE);
                })->orWhere(function ($validUsed): void {
                    $validUsed->where('stockCondition', Stock::CONDITION_USED)
                        ->where('stockPool', Stock::POOL_IN_CUSTODY);
                });
            })
            ->get();

        foreach ($trashed as $stock) {
            $liveSibling = Stock::query()
                ->where('productId', (int) $stock->productId)
                ->where('sectorId', (int) $stock->sectorId)
                ->where('stockCondition', (string) $stock->stockCondition)
                ->where('stockPool', (string) $stock->stockPool)
                ->whereNull('batchNo')
                ->whereNull('lotNo')
                ->exists();

            if ($liveSibling) {
                continue;
            }

            $stock->restore();
            $report['warnings'][] = sprintf(
                'Restored soft-deleted canonical stock row #%d (%s) for product #%d / sector #%d.',
                (int) $stock->id,
                (string) $stock->stockCondition,
                (int) $stock->productId,
                (int) $stock->sectorId
            );
        }
    }

    /**
     * @return array<string, bool>
     */
    private function existingLedgerKeys(string $runHash): array
    {
        $keys = [];

        $sourceKeys = StockLedger::query()
            ->where('sourceKey', 'like', self::LEDGER_SOURCE.':'.$runHash.':%')
            ->pluck('sourceKey');

        foreach ($sourceKeys as $sourceKey) {
            $keys[(string) $sourceKey] = true;
        }

        return $keys;
    }

    // ------------------------------------------------------------------
    // Verification
    // ------------------------------------------------------------------

    /**
     * @param  array<string, array<string, mixed>>  $pairs
     * @param  array<string, bool>  $skipKeys
     * @return list<array{sheet:string,code:string,name:string,expected_good:float,actual_good:float,expected_used:float,actual_used:float}>
     */
    private function comparePairs(array $pairs, array $skipKeys = []): array
    {
        $mismatches = [];
        $stockState = $this->loadStockState($pairs);

        foreach ($pairs as $key => $pair) {
            if (isset($skipKeys[$key])) {
                continue;
            }

            if (($pair['skip_reason'] ?? null) !== null) {
                continue;
            }

            $good = $stockState['stocks'][$key]['good'] ?? [];
            $used = $stockState['stocks'][$key]['used'] ?? [];

            $actualGood = $this->sumQuantity($good);
            $actualUsed = $this->sumQuantity($used);

            $expectedGood = (float) $pair['target_good'];
            $expectedUsed = (float) $pair['target_used'];

            $usedMatches = ($pair['preserve_used'] ?? false) === true
                || abs($actualUsed - $expectedUsed) <= self::TOLERANCE;

            if (
                abs($actualGood - $expectedGood) <= self::TOLERANCE
                && $usedMatches
            ) {
                continue;
            }

            $primary = $pair['rows'][0] ?? ['code' => '', 'name' => '', 'sheet' => (string) ($pair['sheet'] ?? '')];

            $mismatches[] = [
                'sheet' => (string) $primary['sheet'],
                'code' => (string) $primary['code'],
                'name' => (string) $primary['name'],
                'expected_good' => round($expectedGood, 4),
                'actual_good' => round($actualGood, 4),
                'expected_used' => round($expectedUsed, 4),
                'actual_used' => round($actualUsed, 4),
            ];
        }

        return $mismatches;
    }

    /**
     * @param  list<array{sheet:string,code:string,name:string,expected_good:float,actual_good:float,expected_used:float,actual_used:float}>  $mismatches
     */
    private function describeMismatches(array $mismatches): string
    {
        $parts = [];

        foreach (array_slice($mismatches, 0, 5) as $mismatch) {
            $parts[] = sprintf(
                '%s "%s" (%s) expected good %s / used %s but found %s / %s',
                $mismatch['sheet'],
                $mismatch['name'],
                $mismatch['code'] !== '' ? $mismatch['code'] : '-',
                $this->formatQty($mismatch['expected_good']),
                $this->formatQty($mismatch['expected_used']),
                $this->formatQty($mismatch['actual_good']),
                $this->formatQty($mismatch['actual_used'])
            );
        }

        if (count($mismatches) > 5) {
            $parts[] = sprintf('(+%d more)', count($mismatches) - 5);
        }

        return implode('; ', $parts);
    }

    // ------------------------------------------------------------------
    // Reporting helpers
    // ------------------------------------------------------------------

    /**
     * @param  array<string, mixed>  $report
     * @return list<string>
     */
    private function summaryLines(array $report): array
    {
        $lines = [];

        $lines[] = sprintf(
            'company %d; central sector #%d "%s"; family sector %s.',
            (int) $report['company_id'],
            (int) $report['central_sector']['id'],
            (string) $report['central_sector']['name'],
            $report['family_sector']['id'] === null
                ? ($report['family_sector']['created'] ? 'to be created' : 'unresolved')
                : '#'.(int) $report['family_sector']['id'].' "'.$report['family_sector']['name'].'"'
                    .($report['family_sector']['created'] ? ' (created)' : ($report['family_sector']['restored'] ? ' (restored)' : ' (reused)'))
        );

        $lines[] = sprintf(
            'sheets: transport %d row(s) good %s / used %s; family %d row(s) good %s / used %s.',
            (int) $report['sheets']['transport']['rows'],
            $this->formatQty((float) $report['sheets']['transport']['sum_good']),
            $this->formatQty((float) $report['sheets']['transport']['sum_used']),
            (int) $report['sheets']['family']['rows'],
            $this->formatQty((float) $report['sheets']['family']['sum_good']),
            $this->formatQty((float) $report['sheets']['family']['sum_used'])
        );

        $lines[] = sprintf(
            'products: %d matched, %d created, %d restored, %d missing.',
            (int) $report['products']['matched'],
            (int) $report['products']['created'],
            (int) $report['products']['restored'],
            (int) $report['products']['missing']
        );

        $lines[] = sprintf(
            'categories: transport #%d "%s", general #%d "%s".',
            (int) $report['categories']['transport']['id'],
            (string) $report['categories']['transport']['name'],
            (int) $report['categories']['family']['id'],
            (string) $report['categories']['family']['name']
        );

        $lines[] = sprintf(
            'stock: %d pair(s), %d updated, %d unchanged, %d ledger row(s), good %s -> %s, used %s -> %s.',
            (int) $report['stock']['pairs'],
            (int) $report['stock']['updated'],
            (int) $report['stock']['unchanged'],
            (int) $report['stock']['ledger_rows'],
            $this->formatQty((float) $report['stock']['pre_good']),
            $this->formatQty((float) $report['stock']['target_good']),
            $this->formatQty((float) $report['stock']['pre_used']),
            $this->formatQty((float) $report['stock']['target_used'])
        );

        if ($report['blockers'] !== []) {
            $lines[] = sprintf('%d blocker(s): import refuses to run.', count($report['blockers']));
        }

        if ($report['warnings'] !== []) {
            $lines[] = sprintf('%d warning(s).', count($report['warnings']));
        }

        return $lines;
    }

    /**
     * @param  array<string, mixed>  $pair
     */
    private function pairLabel(array $pair): string
    {
        return sprintf(
            'product #%d "%s" / sector #%d "%s"',
            (int) $pair['product_id'],
            (string) ($pair['product']?->productName ?? ''),
            (int) $pair['sector_id'],
            (string) ($pair['sector']?->name ?? '')
        );
    }

    /**
     * @param  array<string, mixed>  $pair
     */
    private function pairUnitName(array $pair): string
    {
        foreach ($pair['rows'] as $row) {
            if (trim((string) ($row['unit'] ?? '')) !== '') {
                return (string) $row['unit'];
            }
        }

        return 'Pcs';
    }

    /**
     * @param  list<Stock>  $stocks
     */
    private function sumQuantity(array $stocks): float
    {
        $total = 0.0;

        foreach ($stocks as $stock) {
            $total += (float) $stock->quantity;
        }

        return round($total, 4);
    }

    private function pairKey(int $productId, int $sectorId): string
    {
        return $productId.':'.$sectorId;
    }

    private function isBlank(mixed $value): bool
    {
        return $value === null || trim((string) $value) === '';
    }

    private function formatQty(float $qty): string
    {
        if (abs($qty - (int) $qty) < 0.0001) {
            return (string) (int) $qty;
        }

        return rtrim(rtrim(sprintf('%.4f', $qty), '0'), '.');
    }

    /**
     * @param  list<mixed>  $values
     */
    private function placeholders(array $values): string
    {
        return implode(',', array_fill(0, max(1, count($values)), '?'));
    }

    /**
     * Keep only the attributes the given table actually has, so the import
     * works on databases where an optional column was never migrated.
     *
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function onlyExistingColumns(string $table, array $attributes): array
    {
        $filtered = [];

        foreach ($attributes as $column => $value) {
            if ($this->hasColumn($table, $column)) {
                $filtered[$column] = $value;
            }
        }

        return $filtered;
    }

    private function hasColumn(string $table, string $column): bool
    {
        $key = $table.'.'.$column;

        if (! array_key_exists($key, $this->columnCache)) {
            $this->columnCache[$key] = Schema::hasTable($table) && Schema::hasColumn($table, $column);
        }

        return $this->columnCache[$key];
    }

    private function reader(): TransportFamilyStockSheetReader
    {
        return $this->reader ??= new TransportFamilyStockSheetReader;
    }
}
