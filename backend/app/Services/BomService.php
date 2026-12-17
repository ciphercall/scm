<?php

namespace App\Services;

use App\Models\Bom;
use App\Models\BomItem;
use App\Models\BomVersion;
use App\Models\Company;
use App\Models\Product;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Exception;

class BomService
{
    private const STATUS_DRAFT = 'draft';
    private const STATUS_PENDING_APPROVAL = 'pending_approval';
    private const STATUS_APPROVED = 'approved';
    private const STATUS_ACTIVE = 'active';
    private const STATUS_INACTIVE = 'inactive';

    // Product category (categories.name) that splits BOMs into two modules:
    //   scope "feed"  -> finished goods in this category only
    //   scope "other" -> finished goods in every other category
    public const FEED_CATEGORY_NAME = 'Finished Feed';
    public const SCOPE_FEED = 'feed';
    public const SCOPE_OTHER = 'other';

    // ---- feed / other scoping ----

    public static function normalizeScope($scope): ?string
    {
        $scope = is_string($scope) ? strtolower(trim($scope)) : null;
        return in_array($scope, [self::SCOPE_FEED, self::SCOPE_OTHER], true) ? $scope : null;
    }

    private function feedProductIdsQuery()
    {
        return DB::table('products')
            ->select('products.id')
            ->whereIn('products.categoryId', function ($q) {
                $q->select('categories.id')
                    ->from('categories')
                    ->where('categories.name', self::FEED_CATEGORY_NAME);
            });
    }

    // Restrict a BOM query to one module. No/unknown scope = untouched
    // (keeps Work Order selectors etc. seeing every BOM).
    public function applyScope($query, $scope, string $productColumn = 'boms.productId')
    {
        $scope = self::normalizeScope($scope);

        if ($scope === self::SCOPE_FEED) {
            return $query->whereIn($productColumn, $this->feedProductIdsQuery());
        }
        if ($scope === self::SCOPE_OTHER) {
            return $query->whereNotIn($productColumn, $this->feedProductIdsQuery());
        }

        return $query;
    }

    public function productMatchesScope(?int $productId, $scope): bool
    {
        $scope = self::normalizeScope($scope);
        if (!$scope || !$productId) {
            return true;
        }

        $isFeed = $this->feedProductIdsQuery()->where('products.id', $productId)->exists();

        return $scope === self::SCOPE_FEED ? $isFeed : !$isFeed;
    }

    public function scopeMismatchMessage($scope): string
    {
        return self::normalizeScope($scope) === self::SCOPE_FEED
            ? 'Only products in the "' . self::FEED_CATEGORY_NAME . '" category can be used in the Feed BOM.'
            : 'Products in the "' . self::FEED_CATEGORY_NAME . '" category must use the Feed BOM module.';
    }

    //  crud
     

    public function create(array $data): Bom
    {
        return DB::transaction(function () use ($data) {

            $data['effectiveFrom'] = $data['effectiveFrom'] ?? now()->toDateString();
            $data['status'] = $data['status'] ?? self::STATUS_DRAFT;

            // bomAdvisor: if this finished good already has a BOM, the new
            // record is a new version of it (not an independent v1.0), and
            // it stays a draft alongside the existing current version until
            // explicitly activated — see activate() below.
            $existingCurrent = !empty($data['productId'])
                ? Bom::where('productId', $data['productId'])
                    ->where('isCurrentVersion', true)
                    ->orderByDesc('id')
                    ->lockForUpdate()
                    ->first()
                : null;

            $data['version'] = $data['version']
                ?? ($existingCurrent ? $this->resolveNextVersion($existingCurrent->version) : '1.0');

            $data['isCurrentVersion'] = array_key_exists('isCurrentVersion', $data)
                ? (bool) $data['isCurrentVersion']
                : !$existingCurrent;

            $data['bomNo'] = $this->generateBomNo();

            $bom = Bom::create($data);

            return $bom;
        });
    }

    // bomAdvisor: next version after the given one, e.g. "1.0" -> "1.1".
    private function resolveNextVersion(?string $version): string
    {
        if (!$version || !is_numeric($version)) {
            return '1.0';
        }

        return number_format((float) $version + 0.1, 1);
    }

    // Stock filter: GOOD, available-pool stock per material in ONE sector, as [productId => qty].
    // Same rule as Current Stock's "Total Good" column: stockPool = available AND stockCondition = good
    // (quarantine, in-custody/used, repair, warranty-hold and qc-failed rows are excluded).
    // Filtered by sector only: the company filter on the form just narrows the sector list, and
    // stocks.companyId can differ from the sector's company (filtering on it hid real stock).
    // Display-only helper for the Create BOM form — never written to the BOM.
    public function getSectorMaterialStock(int $sectorId, array $productIds, ?int $companyId = null): array
    {
        if (empty($productIds)) {
            return [];
        }

        return DB::table('stocks as s')
            ->whereNull('s.deleted_at')
            ->where('s.sectorId', $sectorId)
            ->whereIn('s.productId', $productIds)
            ->where('s.stockPool', 'available')
            ->where('s.stockCondition', 'good')
            ->where('s.quantity', '>', 0)
            ->groupBy('s.productId')
            ->select('s.productId')
            ->selectRaw('SUM(s."quantity") as quantity')
            ->pluck('quantity', 'productId')
            ->map(fn ($qty) => (float) $qty)
            ->all();
    }

    // Prior formulation + BOM history for a finished good, used by BomForm
    // to auto-populate components when the same product already has a BOM,
    // and to render the "previous BOM history" panel. Scoped to the
    // finished good (productId) only — a formulation belongs to the
    // product, not to whichever company happens to be selected on the form.
    public function getAdvisor(int $productId): array
    {
        $history = Bom::with(['items.product:id,productName,productId'])
            ->where('productId', $productId)
            ->orderByDesc('created_at')
            ->get();

        $previousBom = $history->firstWhere('isCurrentVersion', true) ?? $history->first();

        return [
            'hasPreviousBom' => $history->isNotEmpty(),
            'previousBom' => $previousBom,
            'history' => $history,
            'nextVersion' => $this->resolveNextVersion($previousBom->version ?? null),
        ];
    }

    public function update(Bom $bom, array $data): Bom
    {
        if (!in_array($bom->status, [self::STATUS_DRAFT, self::STATUS_INACTIVE], true)) {
            throw new Exception('Only draft/inactive BOM can be updated.');
        }

        $data['updatedBy'] = $data['updatedBy'] ?? auth()->id();
        $bom->update($data);

        return $bom->fresh();
    }

    public function delete(Bom $bom): bool
    {
        if ($bom->status === self::STATUS_ACTIVE) {
            throw new Exception('Active BOM cannot be deleted.');
        }

        return (bool) $bom->delete();
    }

    // add items
     

    public function addItem(Bom $bom, array $data): BomItem
    {
        $this->ensureItemsEditable($bom);

        return DB::transaction(function () use ($bom, $data) {

            $data['quantityWithScrap'] =
                $data['quantity'] * (1 + ($data['scrapPercent'] ?? 0) / 100);

            $data['totalCost'] =
                $data['quantityWithScrap'] * ($data['unitCost'] ?? 0);

            $item = $bom->items()->create($data);

            $this->calculateCosts($bom);

            return $item;
        });
    }

    // update items

    public function updateItem(BomItem $item, array $data): BomItem
    {
        $this->ensureItemsEditable($item->bom);

        return DB::transaction(function () use ($item, $data) {

            $item->update($data);

            $item->quantityWithScrap =
                $item->quantity * (1 + $item->scrapPercent / 100);

            $item->totalCost =
                $item->quantityWithScrap * $item->unitCost;

            $item->save();

            $this->calculateCosts($item->bom);

            return $item->fresh();
        });
    }

        // remove items

    public function removeItem(BomItem $item): bool
    {
        $bom = $item->bom;
        $this->ensureItemsEditable($bom);

        $deleted = $item->delete();

        $this->calculateCosts($bom);

        return $deleted;
    }

    //  versions create 
     

    public function createVersion(Bom $bom, string $version, string $reason): BomVersion
    {
        return DB::transaction(function () use ($bom, $version, $reason) {

            $snapshot = [
                'bom'   => $bom->toArray(),
                'items' => $bom->items()->get()->toArray(),
            ];

            return BomVersion::create([
                'bomId' => $bom->id,
                'version' => $version,
                'effectiveFrom' => now(),
                'snapshot' => $snapshot,
                'changeReason' => $reason,
                'createdBy' => auth()->id() ?? 1,
            ]);
        });
    }

    //  get current version

    public function setCurrentVersion(Bom $bom, string $version): Bom
    {
        DB::transaction(function () use ($bom, $version) {

            Bom::where('productId', $bom->productId)
                ->update(['isCurrentVersion' => false]);

            $bom->version = $version;
            $bom->isCurrentVersion = true;
            $bom->save();
        });

        return $bom->fresh();
    }

    // restore version

    public function restoreVersion(BomVersion $version): Bom
    {
        return DB::transaction(function () use ($version) {

            $snapshot = $version->snapshot;

            $bom = Bom::findOrFail($version->bomId);
            $bom->update($snapshot['bom']);

            $bom->items()->delete();

            foreach ($snapshot['items'] as $item) {
                unset($item['id']);
                $bom->items()->create($item);
            }

            return $bom->fresh('items');
        });
    }

    //  workflow
     

    public function submit(Bom $bom): Bom
    {
        if ($bom->status !== self::STATUS_DRAFT) {
            throw new Exception('Only draft BOM can be submitted.');
        }

        $bom->update([
            'status' => self::STATUS_PENDING_APPROVAL,
            'submittedBy' => auth()->id(),
        ]);

        return $bom;
    }

    public function approve(Bom $bom, int $userId): Bom
    {
        if ($bom->status !== self::STATUS_PENDING_APPROVAL) {
            throw new Exception('BOM not pending approval.');
        }

        $bom->update([
            'status' => self::STATUS_APPROVED,
            'approvedBy' => $userId,
            'approvedAt' => now(),
        ]);

        return $bom;
    }

    public function activate(Bom $bom): Bom
    {
        if (! in_array($bom->status, [self::STATUS_APPROVED, self::STATUS_INACTIVE], true)) {
            throw new Exception('Only approved or inactive BOM can be activated.');
        }

        DB::transaction(function () use ($bom) {
            // bomAdvisor: only one BOM per product may be the current
            // version; activating this one retires any sibling version.
            Bom::where('productId', $bom->productId)
                ->where('id', '!=', $bom->id)
                ->where('isCurrentVersion', true)
                ->update(['isCurrentVersion' => false]);

            $bom->update([
                'status' => self::STATUS_ACTIVE,
                'isCurrentVersion' => true,
            ]);
        });

        return $bom->fresh();
    }

    public function deactivate(Bom $bom): Bom
    {
        if ($bom->status !== self::STATUS_ACTIVE) {
            throw new Exception('Only active BOM can be deactivated.');
        }

        $bom->update([
            'status' => self::STATUS_INACTIVE,
            'isCurrentVersion' => false,
        ]);

        return $bom;
    }

    //  calculations
     

    public function calculateCosts(Bom $bom): array
    {
        $materialCost = $bom->items()->sum('totalCost');

        $laborCost =
            ($bom->standardHours ?? 0) *
            ($bom->overheadRate ?? 0);

        $overheadCost = $bom->overheadRate ?? 0;

        $total = $materialCost + $laborCost + $overheadCost;

        $bom->update([
            'materialCost' => $materialCost,
            'laborCost' => $laborCost,
            'overheadCost' => $overheadCost,
            'totalCost' => $total,
        ]);

        return [
            'materialCost' => $materialCost,
            'laborCost' => $laborCost,
            'overheadCost' => $overheadCost,
            'totalCost' => $total,
        ];
    }

    
    public function getMaterialRequirements(Bom $bom, float $outputQty): array
    {
        $requirements = [];

        foreach ($bom->items as $item) {
            $requiredQty =
                ($item->quantityWithScrap / $bom->outputQty) * $outputQty;

            $requirements[] = [
                'productId' => $item->productId,
                'requiredQty' => round($requiredQty, 4),
                'uom' => $item->uom,
            ];
        }

        return $requirements;
    }

    public function getExplosion(Bom $bom, int $levels = 10): array
    {
        return $this->explodeRecursive($bom, $levels);
    }

    private function explodeRecursive(Bom $bom, int $level, array &$tree = [])
    {
        if ($level <= 0) return $tree;

        foreach ($bom->items as $item) {

            $tree[] = [
                'level' => $level,
                'productId' => $item->productId,
                'quantity' => $item->quantityWithScrap,
            ];

            if ($item->isPhantom && $item->phantomBomId) {
                $childBom = Bom::find($item->phantomBomId);
                if ($childBom) {
                    $this->explodeRecursive($childBom, $level - 1, $tree);
                }
            }
        }

        return $tree;
    }

    //  QUERIES
     

    public function getBomForProduct(int $productId): ?Bom
    {
        return Bom::where('productId', $productId)
            ->where('isCurrentVersion', true)
            ->first();
    }

    public function getActiveBoms(int $companyId): Collection
    {
        return Bom::where('companyId', $companyId)
            ->where('status', 'active')
            ->get();
    }

    //  COPY 
     

    public function copyBom(Bom $bom, array $overrides = []): Bom
    {
        return DB::transaction(function () use ($bom, $overrides) {

            $newBom = $bom->replicate();
            $newBom->fill($overrides);
            $newBom->bomNo = $this->generateBomNo();
            $newBom->status = self::STATUS_DRAFT;
            $newBom->save();

            foreach ($bom->items as $item) {
                $newItem = $item->replicate();
                $newItem->bomId = $newBom->id;
                $newItem->save();
            }

            return $newBom->fresh('items');
        });
    }

    //  GENERATE BOM NUMBER
     

   public function generateBomNo(): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "BOM-{$year}{$month}";
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = Bom::withTrashed()
                ->where('bomNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->bomNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
        });
    }

    private function ensureItemsEditable(Bom $bom): void
    {
        if (!in_array($bom->status, [self::STATUS_DRAFT, self::STATUS_INACTIVE], true)) {
            throw new Exception('Only draft/inactive BOM items can be modified.');
        }
    }
}