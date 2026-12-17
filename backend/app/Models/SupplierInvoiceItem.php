<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupplierInvoiceItem extends Model
{
    use HasFactory;

    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'supplier_invoice_items';

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'invoiceId',
        'productId',
        'poItemId',
        'grnItemId',
        'quantity',
        'deductQty',
        'addQty',
        'uomId',
        'baseQuantity',
        'conversionFactor',
        'unitPrice',
        'discount',
        'discountPercent',
        'taxRate',
        'taxAmount',
        'amount',
        'poQty',
        'poPrice',
        'grnQty',
        'qtyVariance',
        'priceVariance',
        'remarks',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'quantity' => 'decimal:4',
        'deductQty' => 'decimal:4',
        'unitPrice' => 'decimal:2',
        'discount' => 'decimal:2',
        'discountPercent' => 'decimal:2',
        'taxRate' => 'decimal:2',
        'taxAmount' => 'decimal:2',
        'roundAmount' => 'decimal:2',
        'amount' => 'decimal:2',
        'poQty' => 'decimal:4',
        'poPrice' => 'decimal:2',
        'grnQty' => 'decimal:4',
        'qtyVariance' => 'decimal:4',
        'priceVariance' => 'decimal:2',
    ];

    /**
     * Get the supplier invoice that owns this item.
     */
    public function supplierInvoice(): BelongsTo
    {
        return $this->belongsTo(SupplierInvoice::class, 'invoiceId');
    }

    /**
     * Get the product for this item.
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    /**
     * Get the purchase order item if available.
     */
    public function poItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrderItem::class, 'poItemId');
    }

    /**
     * Get the GRN item if available.
     */
    public function grnItem(): BelongsTo
    {
        return $this->belongsTo(GrnItem::class, 'grnItemId');
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'uomId');
    }

    /**
     * Calculate amount automatically.
     */
    protected static function boot()
    {
        parent::boot();

        static::creating(function ($item) {
            $item->calculateAmount();
        });

        static::updating(function ($item) {
            $item->calculateAmount();
        });
    }

    /**
     * Calculate the amount based on net (post-deduction) quantity, unit price,
     * discount (flat or percentage), tax, and a round-off adjustment.
     */
    public function calculateAmount(): void
    {
        $netQty = max(0, (float) $this->quantity - (float) ($this->deductQty ?? 0));
        $subtotal = $netQty * (float) $this->unitPrice;

        $discount = (float) ($this->discount ?? 0);
        $discountPercent = (float) ($this->discountPercent ?? 0);
        if ($discountPercent > 0) {
            $discount = $subtotal * ($discountPercent / 100);
        }

        $afterDiscount = max(0, $subtotal - $discount);
        $this->taxAmount = $afterDiscount * ((float) ($this->taxRate ?? 0) / 100);
        $this->amount = $afterDiscount + $this->taxAmount + (float) ($this->roundAmount ?? 0);
    }

    /**
     * Calculate quantity variance.
     */
    public function calculateQtyVariance(): void
    {
        if ($this->poQty !== null) {
            $this->qtyVariance = $this->quantity - $this->poQty;
        } elseif ($this->grnQty !== null) {
            $this->qtyVariance = $this->quantity - $this->grnQty;
        }
    }

    /**
     * Calculate price variance.
     */
    public function calculatePriceVariance(): void
    {
        if ($this->poPrice !== null) {
            $this->priceVariance = $this->unitPrice - $this->poPrice;
        }
    }

    /**
     * Check if quantity matches.
     */
    public function isQtyMatched(): bool
    {
        return $this->qtyVariance === null || $this->qtyVariance == 0;
    }

    /**
     * Check if price matches.
     */
    public function isPriceMatched(): bool
    {
        return $this->priceVariance === null || $this->priceVariance == 0;
    }

    /**
     * Check if item has any variance.
     */
    public function hasVariance(): bool
    {
        return !$this->isQtyMatched() || !$this->isPriceMatched();
    }

    /**
     * Get variance status for display.
     */
    public function getVarianceStatusAttribute(): string
    {
        if (!$this->hasVariance()) {
            return 'matched';
        }
        
        $issues = [];
        
        if (!$this->isQtyMatched()) {
            $issues[] = 'quantity';
        }
        
        if (!$this->isPriceMatched()) {
            $issues[] = 'price';
        }
        
        return implode(', ', $issues) . ' variance';
    }
}