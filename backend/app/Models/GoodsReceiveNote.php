<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class GoodsReceiveNote extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'grnNo', 'poId', 'vendorId', 'companyId', 'sectorId',
        'parentGrnId', 'qcChunkLogId', 'chunkSequence',
        'grnDate', 'unloadBy', 'unloadById','unloadBill',
        'totalItems', 'totalReceivedQty', 'totalAcceptedQty',
        'totalRejectedQty', 'totalPendingQcQty',
        'status', 'requiresQc', 'directPutaway','isFoc',
        'attachments', 'note',
        'receivedBy', 'verifiedBy', 'verifiedAt', 'adjustedBy', 'adjustedAt', 'stockPostedBy', 'stockPostedAt', 'createdBy', 'updatedBy'
    ];

    protected $casts = [
        'attachments' => 'array',
        'verifiedAt' => 'datetime',
        'adjustedAt' => 'datetime',
        'stockPostedAt' => 'datetime',
        'isFoc' => 'boolean',
        'grnDate' => \App\Casts\DateOnlyCast::class,
    ];

    // Computed, not stored — appended so API responses (via the Resource,
    // when it includes these) always carry the invoiced state without the
    // frontend needing to know about the two different linkage paths below.
    protected $appends = ['isInvoiced', 'invoicedInvoiceId'];

    /* ================= RELATIONSHIPS ================= */

    public function purchaseOrder()
    {
        return $this->belongsTo(PurchaseOrder::class, 'poId');
    }

    public function vendor()
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function items()
    {
        return $this->hasMany(GrnItem::class, 'grnId');
    }

    public function supplierInvoices()
    {
        return $this->hasMany(SupplierInvoice::class, 'grnId');
    }

    /**
     * Many-to-many via the supplier_invoice_grns pivot. A chunk GRN can be
     * referenced by exactly one invoice but the relation is modelled as
     * BelongsToMany so the call site (parent or chunk) can iterate
     * invoices uniformly.
     */
    public function supplierInvoicesViaPivot(): BelongsToMany
    {
        return $this->belongsToMany(
            SupplierInvoice::class,
            'supplier_invoice_grns',
            'grnId',
            'invoiceId'
        )->withTimestamps();
    }

    public function qcInspections()
    {
        return $this->hasMany(QcInspection::class, 'grnId');
    }

    public function putaways()
    {
        return $this->hasMany(Putaway::class, 'grnId');
    }

    public function payableSchedules()
    {
        return $this->hasMany(PayableSchedule::class, 'grnId');
    }

    public function receivedByUser()
    {
        return $this->belongsTo(User::class, 'receivedBy');
    }

    public function verifiedByUser()
    {
        return $this->belongsTo(User::class, 'verifiedBy');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    /* -------- Parent / chunk topology -------- */

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parentGrnId');
    }

    public function chunks(): HasMany
    {
        return $this->hasMany(self::class, 'parentGrnId')->orderBy('chunkSequence');
    }

    public function qcChunkLog(): BelongsTo
    {
        return $this->belongsTo(QcChunkLog::class, 'qcChunkLogId');
    }

    public function scopeParents(Builder $query): Builder
    {
        return $query->whereNull('parentGrnId');
    }

    public function scopeChunks(Builder $query): Builder
    {
        return $query->whereNotNull('parentGrnId');
    }

    /**
     * A GRN/chunk can be invoiced two different ways: a direct single-GRN
     * invoice (SupplierInvoice.grnId → this row, the `supplierInvoices`
     * hasMany) or as one of several chunks merged into an invoice via the
     * supplier_invoice_grns pivot (`supplierInvoicesViaPivot`). Checking
     * only one (as the old uninvoiced_only filter did) lets a
     * merge-invoiced chunk slip through as if it were still available.
     *
     * Eligibility is evaluated per-row, not "has nothing been invoiced
     * anywhere under this GRN": a legacy non-chunk GRN is eligible only if
     * it itself isn't invoiced, but a PARENT with chunks stays eligible as
     * long as AT LEAST ONE of its completed chunks is still uninvoiced —
     * partially invoicing a parent must not remove its remaining
     * un-invoiced chunks from pickers.
     */
    public function scopeNotInvoiced(Builder $query, ?int $exceptInvoiceId = null): Builder
    {
        $notLinked = function (Builder $q) use ($exceptInvoiceId) {
            $q->whereDoesntHave('supplierInvoices')
              ->whereDoesntHave('supplierInvoicesViaPivot');

            if ($exceptInvoiceId) {
                $q->orWhereHas('supplierInvoices', fn ($iq) => $iq->where('supplier_invoices.id', $exceptInvoiceId))
                  ->orWhereHas('supplierInvoicesViaPivot', fn ($iq) => $iq->where('supplier_invoices.id', $exceptInvoiceId));
            }
        };

        return $query->where(function (Builder $outer) use ($notLinked) {
            // Legacy / non-chunk GRN: no children at all, so eligibility
            // depends only on whether this row itself is already invoiced.
            $outer->where(function (Builder $legacy) use ($notLinked) {
                $legacy->doesntHave('chunks')->where($notLinked);
            })
            // Parent with chunks: eligible as long as at least one
            // completed chunk under it is still uninvoiced.
            ->orWhereHas('chunks', function (Builder $chunk) use ($notLinked) {
                $chunk->where('status', 'completed')->where($notLinked);
            });
        });
    }

    /**
     * Whether this specific row (a chunk or a non-chunk GRN) is already tied
     * to a supplier invoice via either linkage path. Relies on
     * `supplierInvoices`/`supplierInvoicesViaPivot` being eager-loaded by
     * the caller — falls back to a query only if they aren't, so this stays
     * correct even when called ad hoc.
     */
    public function getIsInvoicedAttribute(): bool
    {
        $direct = $this->relationLoaded('supplierInvoices')
            ? $this->supplierInvoices->isNotEmpty()
            : $this->supplierInvoices()->exists();

        if ($direct) {
            return true;
        }

        return $this->relationLoaded('supplierInvoicesViaPivot')
            ? $this->supplierInvoicesViaPivot->isNotEmpty()
            : $this->supplierInvoicesViaPivot()->exists();
    }

    public function getInvoicedInvoiceIdAttribute(): ?int
    {
        $direct = $this->relationLoaded('supplierInvoices')
            ? $this->supplierInvoices->first()
            : $this->supplierInvoices()->first();

        if ($direct) {
            return (int) $direct->id;
        }

        $viaPivot = $this->relationLoaded('supplierInvoicesViaPivot')
            ? $this->supplierInvoicesViaPivot->first()
            : $this->supplierInvoicesViaPivot()->first();

        return $viaPivot ? (int) $viaPivot->id : null;
    }

    /* ================= METHODS ================= */

protected static function booted()
{
    static::creating(function ($grn) {
        if (empty($grn->grnNo)) {
            $grn->grnNo = 'TEMP-' . uniqid();
        }
    });

    static::created(function ($grn) {
        // Chunk/explicit numbers (e.g. GRN-260728-C2) must not be overwritten.
        if (!empty($grn->grnNo) && !str_starts_with((string) $grn->grnNo, 'TEMP-')) {
            return;
        }

        // Id-based: always unique, safe inside outer GrnService transactions.
        $grn->update([
            'grnNo' => 'GRN-' . now()->format('ym') . $grn->id,
        ]);
    });
}

    public function calculateTotals(): void
    {
        $this->totalItems = $this->items()->count();
        $this->totalReceivedQty = $this->items()->sum('receivedQty');
        $this->totalAcceptedQty = $this->items()->sum('acceptedQty');
        $this->totalRejectedQty = $this->items()->sum('rejectedQty');
        $this->totalPendingQcQty = $this->items()->sum('pendingQcQty');
        $this->save();
    }

    /**
     * Roll up totals from chunk children into this parent GRN.
     *
     * Idempotent — safe to call after every chunk insert. Sums children
     * (`parentGrnId = $this->id`) only; does NOT touch its own items
     * collection because parents do not carry items in the new topology.
     */
    public function recomputeFromChunks(): void
    {
        if ($this->parentGrnId !== null) {
            // Defensive: only parents aggregate.
            return;
        }

        $aggregates = $this->chunks()
            ->withTrashed()
            ->reorder()
            ->join('grn_items', 'grn_items.grnId', '=', 'goods_receive_notes.id')
            ->selectRaw('
                COUNT(grn_items.id) as item_count,
                COALESCE(SUM(grn_items."receivedQty"), 0) as received_total,
                COALESCE(SUM(grn_items."acceptedQty"), 0) as accepted_total,
                COALESCE(SUM(grn_items."rejectedQty"), 0) as rejected_total,
                COALESCE(SUM(grn_items."pendingQcQty"), 0) as pending_total
            ')
            ->first();

        // Roll up lifecycle timestamps from chunks so the parent reflects
        // the latest reconciliation state. Mirrors the chunk-driven
        // completion model — once all chunks are stock-posted/adjusted,
        // the parent inherits the latest timestamps and becomes
        // invoice-eligible without manual completion.
        $chunkSummary = $this->chunks()
            ->reorder()
            ->selectRaw('
                COUNT(*) as total_chunks,
                COUNT(*) FILTER (WHERE status = \'completed\') as completed_chunks,
                MAX("adjustedAt") as latest_adjusted_at,
                MAX("stockPostedAt") as latest_stock_posted_at,
                COALESCE(SUM("unloadBill"), 0) as unload_bill_total
            ')
            ->first();

        $payload = [
            'totalItems'         => (int) ($aggregates->item_count ?? 0),
            'totalReceivedQty'   => (float) ($aggregates->received_total ?? 0),
            'totalAcceptedQty'   => (float) ($aggregates->accepted_total ?? 0),
            'totalRejectedQty'   => (float) ($aggregates->rejected_total ?? 0),
            'totalPendingQcQty'  => (float) ($aggregates->pending_total ?? 0),
            // Each chunk is its own delivery/unload event with its own
            // bill; the parent shows the total across every chunk. A PO
            // with 3 unload bills of e.g. 500/700/300 rolls up to 1500
            // here automatically every time a chunk is added or edited.
            'unloadBill'         => (float) ($chunkSummary->unload_bill_total ?? 0),
        ];

        if ($chunkSummary && (int) $chunkSummary->total_chunks > 0) {
            $allComplete = (int) $chunkSummary->total_chunks === (int) $chunkSummary->completed_chunks;
            if ($allComplete && $this->status !== 'completed') {
                $payload['status'] = 'completed';
            }
            if (!empty($chunkSummary->latest_adjusted_at)) {
                $payload['adjustedAt'] = $chunkSummary->latest_adjusted_at;
            }
            if (!empty($chunkSummary->latest_stock_posted_at)) {
                $payload['stockPostedAt'] = $chunkSummary->latest_stock_posted_at;
            }
        }

        $this->forceFill($payload)->save();
    }

    public function verify(int $userId): void
    {
        $nextStatus = 'pending_qc';

        $this->update([
            'status' => $nextStatus,
            'verifiedBy' => $userId,
            'verifiedAt' => now()
        ]);

        $this->items()->where('status', 'received')->update([
            'status' => $nextStatus,
        ]);
    }

    public function complete(): void
    {
        $this->update(['status' => 'completed']);
    }

    public function canStartQc(): bool
    {
        return $this->requiresQc && in_array($this->status, ['received', 'pending_qc']);
    }

    public function canPutaway(): bool
    {
        return false;
    }

    public function updatePoReceivedQuantities(): void
    {
        $this->loadMissing('purchaseOrder');

        if ($this->purchaseOrder) {
            app(\App\Services\PurchaseOrderService::class)
                ->syncReceivingState($this->purchaseOrder);
        }
    }
}