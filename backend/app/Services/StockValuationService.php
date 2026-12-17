<?php

namespace App\Services;

use App\Models\StockValuation;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;

class StockValuationService
{
    private const REPORT_COLUMNS = [
        'id', 'productId', 'sectorId', 'companyId', 'valuationDate', 'method', 'quantity',
        'unitCost', 'totalValue', 'standardCost', 'variance', 'periodStart', 'periodEnd',
        'isPeriodClosed', 'createdBy', 'created_at', 'updated_at',
    ];

    private function applyDateWindow($query, ?string $startDate = null, ?string $endDate = null)
    {
        if (!empty($startDate)) {
            $query->whereDate('valuationDate', '>=', $startDate);
        }

        if (!empty($endDate)) {
            $query->whereDate('valuationDate', '<=', $endDate);
        }

        return $query;
    }

    /**
     * Calculate stock valuation for a product
     */
    public function calculateValuation(int $productId, int $sectorId, string $method = 'fifo', string $date = null): StockValuation
    {
        $date = $date ?? now()->toDateString();

        return DB::transaction(function () use ($productId, $sectorId, $method, $date) {
            $companyId = Stock::query()
                ->where('productId', $productId)
                ->where('sectorId', $sectorId)
                ->value('companyId');

            if ($companyId === null) {
                throw new \RuntimeException('No stock record was found for the selected product and sector.');
            }

            // Get or create valuation record
            $valuation = StockValuation::where('productId', $productId)
                ->where('sectorId', $sectorId)
                ->where('valuationDate', $date)
                ->first();

            if (!$valuation) {
                $valuation = new StockValuation([
                    'productId' => $productId,
                    'sectorId' => $sectorId,
                    'companyId' => $companyId,
                    'valuationDate' => $date,
                    'method' => $method,
                    'periodStart' => date('Y-m-01', strtotime($date)),
                    'periodEnd' => date('Y-m-t', strtotime($date)),
                    'createdBy' => Auth::id() ?: User::query()->orderBy('id')->value('id'),
                ]);
            }

            if (!$valuation->createdBy) {
                throw new \RuntimeException('Unable to attribute stock valuation: no authenticated or available user.');
            }

            // Get current stock
            $totalStock = Stock::where('productId', $productId)
                ->where('sectorId', $sectorId)
                ->sum('quantity');

            $valuation->quantity = $totalStock;

            // Calculate based on method
             switch ($method) {
                case 'fifo':
                    $this->calculateFIFO($valuation);
                    break;
                case 'lifo':
                    $this->calculateLIFO($valuation);
                    break;
                case 'weighted_average':
                    $this->calculateWeightedAverage($valuation);
                    break;
                case 'standard':
                    $this->calculateStandardCost($valuation);
                    break;
                default:
                    $this->calculateWeightedAverage($valuation);
            }


            $valuation->save();

            return $valuation;
        });
    }

    /**
     * Calculate FIFO valuation
     */
    protected function calculateFIFO(StockValuation $valuation): void
    {
        // Get all receipts ordered by date (oldest first)
        $receipts = StockLedger::where('productId', $valuation->productId)
            ->where('sectorId', $valuation->sectorId)
            ->where('inQty', '>', 0)
            ->where('transactionDate', '<=', $valuation->valuationDate)
            ->orderBy('transactionDate')
            ->orderBy('id')
            ->get();

        // Get all issues
        $issues = StockLedger::where('productId', $valuation->productId)
            ->where('sectorId', $valuation->sectorId)
            ->where('outQty', '>', 0)
            ->where('transactionDate', '<=', $valuation->valuationDate)
            ->orderBy('transactionDate')
            ->orderBy('id')
            ->get();

        // Build cost layers
        $layers = [];
        foreach ($receipts as $receipt) {
        $dateObj = is_string($receipt->transactionDate) 
                ? \Carbon\Carbon::parse($receipt->transactionDate) 
                : $receipt->transactionDate;

        $layers[] = [
            'date' => $dateObj->toDateString(),
            'quantity' => $receipt->inQty,
            'unitCost' => $receipt->unitCost,
            'totalCost' => $receipt->totalCost,
            'remainingQty' => $receipt->inQty,
        ];
    }

        // Consume layers with issues (FIFO - oldest first)
        $totalIssued = $issues->sum('outQty');
        $remainingToConsume = $totalIssued;

        foreach ($layers as &$layer) {
            if ($remainingToConsume <= 0) break;

            $consumeQty = min($layer['remainingQty'], $remainingToConsume);
            $layer['remainingQty'] -= $consumeQty;
            $remainingToConsume -= $consumeQty;
        }

        // Remove fully consumed layers
        $layers = array_filter($layers, function($layer) {
            return $layer['remainingQty'] > 0;
        });

        // Calculate total value
        $totalValue = 0;
        $totalQty = 0;
        foreach ($layers as $layer) {
            $totalValue += $layer['remainingQty'] * $layer['unitCost'];
            $totalQty += $layer['remainingQty'];
        }

        $valuation->costLayers = array_values($layers);
        $valuation->unitCost = $totalQty > 0 ? $totalValue / $totalQty : 0;
        $valuation->totalValue = $totalValue;
    }

    /**
     * Calculate LIFO valuation
     */
    protected function calculateLIFO(StockValuation $valuation): void
    {
        // Get all receipts ordered by date (newest first for LIFO)
        $receipts = StockLedger::where('productId', $valuation->productId)
            ->where('sectorId', $valuation->sectorId)
            ->where('inQty', '>', 0)
            ->where('transactionDate', '<=', $valuation->valuationDate)
            ->orderBy('transactionDate', 'desc')
            ->orderBy('id', 'desc')
            ->get();

        // Get all issues
        $issues = StockLedger::where('productId', $valuation->productId)
            ->where('sectorId', $valuation->sectorId)
            ->where('outQty', '>', 0)
            ->where('transactionDate', '<=', $valuation->valuationDate)
            ->sum('outQty');

        // Build cost layers (reverse order for LIFO)
        $layers = [];
        foreach ($receipts as $receipt) {
            $layers[] = [
                'date' => $receipt->transactionDate->toDateString(),
                'quantity' => $receipt->inQty,
                'unitCost' => $receipt->unitCost,
                'totalCost' => $receipt->totalCost,
                'remainingQty' => $receipt->inQty,
            ];
        }

        // Consume layers with issues (LIFO - newest first)
        $remainingToConsume = $issues;

        foreach ($layers as &$layer) {
            if ($remainingToConsume <= 0) break;

            $consumeQty = min($layer['remainingQty'], $remainingToConsume);
            $layer['remainingQty'] -= $consumeQty;
            $remainingToConsume -= $consumeQty;
        }

        // Remove fully consumed layers
        $layers = array_filter($layers, function($layer) {
            return $layer['remainingQty'] > 0;
        });

        // Calculate total value
        $totalValue = 0;
        $totalQty = 0;
        foreach ($layers as $layer) {
            $totalValue += $layer['remainingQty'] * $layer['unitCost'];
            $totalQty += $layer['remainingQty'];
        }

        $valuation->costLayers = array_values($layers);
        $valuation->unitCost = $totalQty > 0 ? $totalValue / $totalQty : 0;
        $valuation->totalValue = $totalValue;
    }

    /**
     * Calculate Weighted Average valuation
     */
    protected function calculateWeightedAverage(StockValuation $valuation): void
    {
        // Get all receipts
        $receipts = StockLedger::where('productId', $valuation->productId)
            ->where('sectorId', $valuation->sectorId)
            ->where('inQty', '>', 0)
            ->where('transactionDate', '<=', $valuation->valuationDate)
            ->get();

        $totalQty = $receipts->sum('inQty');
        $totalValue = $receipts->sum('totalCost');

        // Subtract issues
        $totalIssued = StockLedger::where('productId', $valuation->productId)
            ->where('sectorId', $valuation->sectorId)
            ->where('outQty', '>', 0)
            ->where('transactionDate', '<=', $valuation->valuationDate)
            ->sum('outQty');

        $remainingQty = $totalQty - $totalIssued;
        $avgCost = $totalQty > 0 ? $totalValue / $totalQty : 0;
        $remainingValue = $remainingQty * $avgCost;

        $valuation->unitCost = $avgCost;
        $valuation->totalValue = $remainingValue;
        $valuation->quantity = $remainingQty;
    }

    /**
     * Calculate Standard Cost valuation
     */
    protected function calculateStandardCost(StockValuation $valuation): void
    {
        // Get standard cost from product
        $product = Stock::query()
            ->where('productId', $valuation->productId)
            ->where('sectorId', $valuation->sectorId)
            ->first()?->product;
        $standardCost = $product?->standardCost ?? 0;

        // Calculate quantity
        $totalStock = Stock::where('productId', $valuation->productId)
            ->where('sectorId', $valuation->sectorId)
            ->sum('quantity');

        $valuation->standardCost = $standardCost;
        $valuation->unitCost = $standardCost;
        $valuation->totalValue = $totalStock * $standardCost;
        $valuation->quantity = $totalStock;

        // Calculate variance (difference from actual weighted average)
        $this->calculateWeightedAverage($valuation);
        $actualCost = $valuation->unitCost;
        $valuation->unitCost = $standardCost;
        $valuation->totalValue = $totalStock * $standardCost;
        $valuation->variance = ($actualCost - $standardCost) * $totalStock;
    }

    /**
     * Add cost layer for FIFO/LIFO
     */
    public function addCostLayer(int $productId, int $sectorId, float $qty, float $unitCost, string $date): void
    {
        $valuation = StockValuation::where('productId', $productId)
            ->where('sectorId', $sectorId)
            ->where('valuationDate', date('Y-m-d', strtotime($date)))
            ->first();

        if ($valuation && in_array($valuation->method, ['fifo', 'lifo'])) {
            $valuation->addCostLayer($qty, $unitCost, $date);
        }
    }

    /**
     * Get cost for stock issue based on valuation method
     */
    public function getCostForIssue(int $productId, int $sectorId, float $qty, string $method = 'weighted_average'): float
    {
        $valuation = StockValuation::where('productId', $productId)
            ->where('sectorId', $sectorId)
            ->where('method', $method)
            ->orderBy('valuationDate', 'desc')
            ->first();

        if (!$valuation) {
            // Calculate on the fly
            $valuation = $this->calculateValuation($productId, $sectorId, $method);
        }

        switch ($method) {
            case 'fifo':
                $consumed = $valuation->consumeFIFO($qty);
                return $this->calculateWeightedCostFromLayers($consumed);
            
            case 'lifo':
                $consumed = $valuation->consumeLIFO($qty);
                return $this->calculateWeightedCostFromLayers($consumed);
            
            case 'weighted_average':
            default:
                return $valuation->unitCost;
        }
    }

    /**
     * Calculate weighted cost from consumed layers
     */
    protected function calculateWeightedCostFromLayers(array $layers): float
    {
        if (empty($layers)) {
            return 0;
        }

        $totalQty = array_sum(array_column($layers, 'quantity'));
        $totalValue = array_sum(array_column($layers, 'totalCost'));

        return $totalQty > 0 ? $totalValue / $totalQty : 0;
    }

    /**
     * Close accounting period
     */
    public function closePeriod(int $productId, int $sectorId, string $periodEnd): bool
    {
        return DB::transaction(function () use ($productId, $sectorId, $periodEnd) {
            $valuations = StockValuation::where('productId', $productId)
                ->where('sectorId', $sectorId)
                ->where('periodEnd', $periodEnd)
                ->where('isPeriodClosed', false)
                ->get();

            foreach ($valuations as $valuation) {
                $valuation->closePeriod();
            }

            return true;
        });
    }

    /**
     * Get valuation report
     */
    public function getValuationReport(array $filters = [], ?int $perPage = null)
    {
        $columns = !empty($filters['withLayers'])
            ? [...self::REPORT_COLUMNS, 'costLayers']
            : self::REPORT_COLUMNS;

        $query = StockValuation::query()
            ->select($columns)
            ->with([
                'product:id,productId,productName',
                'sector:id,name',
                'creator:id,name',
            ]);

        if (!empty($filters['companyId'])) {
            $query->where('companyId', $filters['companyId']);
        }

        if (!empty($filters['productId'])) {
            $query->where('productId', $filters['productId']);
        }

        if (array_key_exists('sectorIds', $filters) && is_array($filters['sectorIds'])) {
            if (count($filters['sectorIds']) === 0) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sectorId', $filters['sectorIds']);
            }
        } elseif (!empty($filters['sectorId'])) {
            $query->where('sectorId', $filters['sectorId']);
        }

        if (!empty($filters['method'])) {
            $query->where('method', $filters['method']);
        }

        if (array_key_exists('periodClosed', $filters)) {
            $query->where('isPeriodClosed', (bool) $filters['periodClosed']);
        }

        if (!empty($filters['search'])) {
            $search = trim((string) $filters['search']);
            $query->where(function ($searchQuery) use ($search) {
                $searchQuery->where('method', 'ilike', "%{$search}%")
                    ->orWhereHas('product', function ($productQuery) use ($search) {
                        $productQuery->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('sector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"));

                if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $search) === 1) {
                    $searchQuery->orWhereDate('valuationDate', $search);
                }
            });
        }

        $this->applyDateWindow($query, $filters['startDate'] ?? null, $filters['endDate'] ?? null);

        $query->orderBy('valuationDate', 'desc');

        if ($perPage !== null) {
            return $query->paginate($perPage);
        }

        return $query->get();
    }

    /**
     * Recalculate all valuations for a period
     */
    public function recalculateAll(int $companyId, string $startDate, string $endDate, string $method = 'weighted_average'): int
    {
        $products = Stock::where('companyId', $companyId)
            ->distinct()
            ->pluck('productId');

        $sectors = Stock::where('companyId', $companyId)
            ->distinct()
            ->pluck('sectorId');

        $count = 0;

        foreach ($products as $productId) {
            foreach ($sectors as $sectorId) {
                $this->calculateValuation($productId, $sectorId, $method, $endDate);
                $count++;
            }
        }

        return $count;
    }

    /**
     * Compare valuation methods
     */
    public function compareValuationMethods(int $productId, int $sectorId, string $date = null)
    {
        $date = $date ?? now()->toDateString();
        $methods = ['fifo', 'lifo', 'weighted_average'];
        $comparison = [];

        foreach ($methods as $method) {
            $valuation = $this->calculateValuation($productId, $sectorId, $method, $date);
            
            $comparison[$method] = [
                'quantity' => $valuation->quantity,
                'unitCost' => $valuation->unitCost,
                'totalValue' => $valuation->totalValue,
            ];
        }

        return $comparison;
    }
}