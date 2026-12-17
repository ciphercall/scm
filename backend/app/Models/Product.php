<?php

namespace App\Models;

use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use HasFactory, HasUserAttribution, SoftDeletes;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
        'qcParameters' => 'array',
        'warrantyPolicy' => 'array',
        'multiImage' => 'array',
        'overHeadCost' => 'decimal:2',
        'hasBatchTracking' => 'boolean',
        'hasExpiryTracking' => 'boolean',
        'hasSerialTracking' => 'boolean',
        'qcRequired' => 'boolean',
        'hasWarranty' => 'boolean',
        'isConsumable' => 'boolean',
        'isAsset' => 'boolean',
        'isService' => 'boolean',
        'isRawMaterial' => 'boolean',
        'isScaleable' => 'boolean',
        'isForeign' => 'boolean',
        'isSecretCode' => 'boolean',
        'isPersonal' => 'boolean',

        ];
    }

    /**
     * Relationships
     */

    // Each product belongs to a specific company
    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    // Each product belongs to a specific category
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'categoryId');
    }

    // Each product belongs to a specific subcategory
    public function subCategory(): BelongsTo
    {
        return $this->belongsTo(SubCategory::class, 'subCategoryId');
    }

    // Each product belongs to a specific child category
    public function childCategory(): BelongsTo
    {
        return $this->belongsTo(ChildCategory::class, 'childCategoryId');
    }

    // Each product has a unit of measure
    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'unitId');
    }

    public function uomGroup(): BelongsTo
    {
        return $this->belongsTo(UomGroup::class, 'uomGroupId');
    }

    public function allowedUoms(): HasMany
    {
        return $this->hasMany(ProductAllowedUom::class, 'productId');
    }

    public function defaultPurchaseUom(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'defaultPurchaseUomId');
    }

    public function defaultIssueUom(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'defaultIssueUomId');
    }

    public function defaultTransferUom(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'defaultTransferUomId');
    }

    public function defaultSaleUom(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'defaultSaleUomId');
    }

    /**
     * Workflow and Status
     */

    // Each product was created by a specific user
    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'crBy');
    }

    // Each product was approved by a specific user
    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'appBy');
    }

    public function preferredVendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'preferredVendorId');
    }

    public function warranties(): HasMany
    {
        return $this->hasMany(Warranty::class, 'productId');
    }

    public function brandRecord(): BelongsTo
    {
        return $this->belongsTo(Brand::class, 'brandId');
    }

    public function vendorPrices(): HasMany
    {
        return $this->hasMany(VendorProductPrice::class, 'productId');
    }

    public function qcParameters(): HasMany
    {
        return $this->hasMany(QcParameter::class, 'productId');
    }

    public function approvedVendors(): BelongsToMany
    {
        return $this->belongsToMany(Vendor::class, 'approved_vendor_lists', 'productId', 'vendorId')
            ->withPivot(['categoryId', 'companyId', 'status', 'approvalDate', 'expiryDate'])
            ->withTimestamps();
    }

    public function getIsLowStockAttribute(): bool
    {
        if ($this->reorderLevel === null || $this->reorderLevel <= 0) {
            return false;
        }

        $currentStock = $this->getAttribute('currentStock');

        if ($currentStock === null) {
            return false;
        }

        return (float) $currentStock < (float) $this->reorderLevel;
    }

    public function getIsNearExpiryAttribute(): bool
    {
        if (!$this->hasExpiryTracking || !$this->shelfLifeDays || !$this->created_at) {
            return false;
        }

        $expiryDate = $this->created_at->copy()->addDays((int) $this->shelfLifeDays);

        return now()->diffInDays($expiryDate, false) <= 30;
    }

    public function getLatestPurchasePrice(?int $vendorId = null): ?float
    {
        $query = PurchasePriceHistory::query()->where('productId', $this->id);

        if ($vendorId !== null) {
            $query->where('vendorId', $vendorId);
        }

        $price = $query->orderByDesc('priceDate')->value('unitPrice');

        return $price !== null ? (float) $price : null;
    }

    /**
     * @return Collection<int, ApprovedVendorList>
     */
    public function getApprovedVendorList(): Collection
    {
        return ApprovedVendorList::query()
            ->where('productId', $this->id)
            ->active()
            ->get();
    }

    public function requiresQc(): bool
    {
        return $this->qcRequired || !empty($this->qcParameters);
    }

    /**
     * Accessors and Mutators (Optional)
     */
    // Add any custom accessors or mutators if needed for handling data transformation

    /**
     * Scopes (Optional)
     */
    // Add any query scopes if needed for filtering products


    //product unique code
    public static function boot()
    {
        parent::boot();

        static::creating(function ($model) {

            $model->productId = 'P' . date('y') . str_pad(self::max('id') + 1, 4, '0', STR_PAD_LEFT);
        });
    }
}