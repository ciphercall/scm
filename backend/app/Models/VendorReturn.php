<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

class VendorReturn extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'returnNo',
        'companyId',
        'sectorId',
        'vendorId',
        'poId',
        'grnId',
        'qcInspectionId',
        'qcChunkLogId',
        'returnDate',
        'returnReason',
        'description',
        'totalItems',
        'totalQty',
        'totalValue',
        'status',
        'expectedResolution',
        'actualResolution',
        'replacementReceiveDestination',
        'replacementMainSectorId',
        'replacementGrnId',
        'creditNoteId',
        'shipmentMethod',
        'trackingNo',
        'shipmentDate',
        'vendorReceivedDate',
        'attachments',
        'remarks',
        'vendorRemarks',
        'approvedBy',
        'approvedAt',
        'createdBy',
        'sales_transaction_id',
        'sales_synced_at',
        'sales_reversal_transaction_id',
    ];

    protected $casts = [
        'returnDate' => \App\Casts\DateOnlyCast::class,
        'shipmentDate' => \App\Casts\DateOnlyCast::class,
        'vendorReceivedDate' => \App\Casts\DateOnlyCast::class,
        'approvedAt' => 'datetime',
        'attachments' => 'array',
        'totalValue' => 'decimal:2',
        'sales_synced_at' => 'datetime',
    ];

    
    // Relationships
    
    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function vendor()
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function purchaseOrder()
    {
        return $this->belongsTo(PurchaseOrder::class, 'poId');
    }

    public function grn()
    {
        return $this->belongsTo(GoodsReceiveNote::class, 'grnId');
    }

    public function qcInspection()
    {
        return $this->belongsTo(QcInspection::class, 'qcInspectionId');
    }

    public function qcChunkLog()
    {
        return $this->belongsTo(QcChunkLog::class, 'qcChunkLogId');
    }

    public function replacementGrn()
    {
        return $this->belongsTo(GoodsReceiveNote::class, 'replacementGrnId');
    }

    public function replacementMainSector()
    {
        return $this->belongsTo(Sector::class, 'replacementMainSectorId');
    }

    public function qcFailedItems()
    {
        return $this->hasMany(QcFailedItem::class, 'vendorReturnId');
    }

    public function items()
    {
        return $this->hasMany(VendorReturnItem::class, 'returnId');
    }

    public function creditNote()
    {
        return $this->belongsTo(CreditNote::class, 'creditNoteId');
    }

    public function approvedByUser()
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    
    // Number Generator
   public static function generateReturnNo(): string
    {
        return DB::transaction(function () {
            $prefix = 'VR-' . now()->format('ym');
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = self::withTrashed()
                ->where('returnNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->returnNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
        });
    }
    
    // Workflow Methods
    
    public function submit(): void
    {
        if ($this->status !== 'draft') {
            throw new \Exception('Only draft returns can be submitted.');
        }

        $this->status = 'pending_approval';
        $this->save();
    }

    public function approve(int $userId): void
    {
        if ($this->status !== 'pending_approval') {
            throw new \Exception('Return must be pending approval.');
        }

        $this->status = 'approved';
        $this->approvedBy = $userId;
        $this->approvedAt = Carbon::now();
        $this->save();
    }

    public function ship(string $shipmentMethod = null, string $trackingNo = null): void
    {
        if (! in_array($this->status, ['approved', 'pending_pickup'], true)) {
            throw new \Exception('Return must be approved (or pending pickup) before shipping.');
        }

        $this->status = 'shipped';
        $this->shipmentMethod = $shipmentMethod;
        $this->trackingNo = $trackingNo;
        $this->shipmentDate = Carbon::today();
        $this->save();
    }

    public function complete(string $resolution = null): void
    {
        if (!in_array($this->status, ['shipped', 'received_by_vendor'])) {
            throw new \Exception('Return must be shipped or received to complete.');
        }

        $this->status = 'closed';
        $this->actualResolution = $resolution;
        $this->vendorReceivedDate = Carbon::today();
        $this->save();
    }

    public function cancel(): void
    {
        if ($this->status === 'closed') {
            throw new \Exception('Closed returns cannot be cancelled.');
        }

        $this->status = 'cancelled';
        $this->save();
    }

    
    // Totals Calculation
    
    public function calculateTotals(): void
    {
        $this->loadMissing('items');

        $this->totalItems = $this->items->count();
        $this->totalQty = $this->items->sum('quantity');
        $this->totalValue = $this->items->sum(function ($item) {
            return $item->quantity * $item->unitPrice;
        });

        $this->save();
    }

    
    // Credit Note Link
    
    public function linkCreditNote(int $creditNoteId): void
    {
        $this->creditNoteId = $creditNoteId;
        $this->status = 'credit_received';
        $this->actualResolution = 'credit_note';
        $this->save();
    }
}
