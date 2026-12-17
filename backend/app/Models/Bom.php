<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\{BelongsTo, HasMany};
use Illuminate\Support\Facades\DB;

class Bom extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'bomNo', 'companyId', 'productId', 'outputQty', 'outputUom',
        'name', 'description', 'version', 'effectiveFrom', 'effectiveTo',
        'isCurrentVersion', 'bomType', 'bomCategory', 'bomAdvisor', 'routingSteps', 'standardHours',
        'overheadRate', 'materialCost', 'laborCost', 'overheadCost',
        'totalCost', 'expectedYield', 'scrapRate', 'status', 'remarks',
        'attachments', 'approvedBy', 'approvedAt', 'createdBy',
        'updatedBy', 'submittedBy',
    ];

    protected $casts = [
        'outputQty' => 'decimal:4',
        'effectiveFrom' => 'date',
        'effectiveTo' => 'date',
        'isCurrentVersion' => 'boolean',
        'routingSteps' => 'array',
        'standardHours' => 'decimal:2',
        'overheadRate' => 'decimal:2',
        'materialCost' => 'decimal:2',
        'laborCost' => 'decimal:2',
        'overheadCost' => 'decimal:2',
        'totalCost' => 'decimal:2',
        'expectedYield' => 'decimal:2',
        'scrapRate' => 'decimal:2',
        'attachments' => 'array',
        'approvedAt' => 'datetime',
    ];

    // bomAdvisor: computed fields surfaced on every Bom payload so the
    // frontend (advisor panel, history list, print) doesn't have to
    // recompute per-unit cost / display labels itself.
    protected $appends = ['perUnitCost', 'displayName'];

    // Cost of the finished good per single output unit (totalCost / outputQty).
    public function getPerUnitCostAttribute()
    {
        $outputQty = (float) ($this->outputQty ?? 0);

        if ($outputQty <= 0) {
            return 0;
        }

        return round(((float) ($this->totalCost ?? 0)) / $outputQty, 4);
    }

    // "<name> - v<version> - <created date>", e.g. "Finished product BOM - v1.1 - 09/09/2026"
    public function getDisplayNameAttribute()
    {
        $parts = array_filter([
            $this->name,
            $this->version ? 'v' . $this->version : null,
            $this->created_at ? $this->created_at->format('m/d/Y') : null,
        ]);

        return implode(' - ', $parts);
    }

    // Relationships
    public function items(): HasMany
    {
        return $this->hasMany(BomItem::class, 'bomId')->orderBy('sequence');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submittedBy');
    }

    public function versions(): HasMany
    {
        return $this->hasMany(BomVersion::class, 'bomId');
    }

    public function workOrders(): HasMany
    {
        return $this->hasMany(WorkOrder::class, 'bomId');
    }

    // Business Methods

    public static function generateBomNo($companyId)
    {
        $count = self::where('companyId', $companyId)->count() + 1;
        return 'BOM-' . str_pad($count, 5, '0', STR_PAD_LEFT);
    }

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


        //    BOM Explosion (Recursive)
    

    public function getExplosion($result = 1, &$results = [])
    {
        foreach ($this->items as $item) {

            $requiredQty = $item->quantity * $result;

            $results[] = [
                'product_id' => $item->productId,
                'quantity' => $requiredQty,
                'level' => $item->level ?? 1
            ];

            // If component has its own BOM
            $childBom = self::where('productId', $item->productId)
                ->where('isCurrentVersion', true)
                ->first();

            if ($childBom) {
                $childBom->getExplosion($requiredQty, $results);
            }
        }

        return $results;
    }

        //    Version Management
    

    public function createVersion($newVersion = null)
    {
        DB::transaction(function () use ($newVersion) {

            $this->update(['isCurrentVersion' => false]);

            $newBom = $this->replicate();
            $newBom->version = $newVersion ?? $this->incrementVersion($this->version);
            $newBom->isCurrentVersion = true;
            $newBom->status = 'draft';
            $newBom->push();

            foreach ($this->items as $item) {
                $newItem = $item->replicate();
                $newItem->bomId = $newBom->id;
                $newItem->save();
            }
        });
    }

    protected function incrementVersion($version)
    {
        return number_format((float)$version + 0.1, 1);
    }

    public function setCurrentVersion()
    {
        self::where('productId', $this->productId)
            ->where('companyId', $this->companyId)
            ->update(['isCurrentVersion' => false]);

        $this->update(['isCurrentVersion' => true]);
    }

    public function activate()
    {
        $this->update(['status' => 'active']);
    }

    public function deactivate()
    {
        $this->update(['status' => 'inactive']);
    }

        //    Material Requirement Calculation
    

    public function getMaterialRequirements($outputQty)
    {
        $result = $outputQty / $this->outputQty;
        return $this->getExplosion($result);
    }

        //    Phantom Handling
    

    public function hasPhantomComponents()
    {
        return $this->items()
            ->whereHas('product', function ($q) {
                $q->where('bomType', 'phantom');
            })->exists();
    }

    public function getPhantomExplosion()
    {
        $results = [];

        foreach ($this->items as $item) {

            $childBom = self::where('productId', $item->productId)
                ->where('bomType', 'phantom')
                ->where('isCurrentVersion', true)
                ->first();

            if ($childBom) {
                $childBom->getExplosion($item->quantity, $results);
            }
        }

        return $results;
    }
}
