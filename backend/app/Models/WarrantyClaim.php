<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Carbon\Carbon;

class WarrantyClaim extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'claimNo',
        'warrantyId',
        'companyId',
        'claimDate',
        'issueTitle',
        'issueDescription',
        'issueOccurredDate',
        'claimType',
        'status',
        'vendorTicketNo',
        'acknowledgedDate',
        'expectedResolutionDate',
        'actualResolutionDate',
        'resolution',
        'resolutionDetails',
        'claimAmount',
        'approvedAmount',
        'shippingMethod',
        'trackingNo',
        'sentDate',
        'receivedBackDate',
        'photos',
        'attachments',
        'remarks',
        'vendorRemarks',
        'createdBy',
    ];

    protected $casts = [
        'claimDate' => \App\Casts\DateOnlyCast::class,
        'issueOccurredDate' => \App\Casts\DateOnlyCast::class,
        'acknowledgedDate' => \App\Casts\DateOnlyCast::class,
        'expectedResolutionDate' => \App\Casts\DateOnlyCast::class,
        'actualResolutionDate' => \App\Casts\DateOnlyCast::class,
        'sentDate' => \App\Casts\DateOnlyCast::class,
        'receivedBackDate' => \App\Casts\DateOnlyCast::class,
        'photos' => 'array',
        'attachments' => 'array',
        'claimAmount' => 'decimal:2',
        'approvedAmount' => 'decimal:2',
    ];

    
    // Relationships
    

    public function warranty()
    {
        return $this->belongsTo(Warranty::class, 'warrantyId');
    }

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function items()
    {
        return $this->hasMany(WarrantyClaimItem::class, 'warrantyClaimId');
    }

    public function returnItems()
    {
        return $this->hasMany(WarrantyClaimReturnItem::class, 'warrantyClaimId');
    }

    
    // Claim Number Generator
    

   public static function generateClaimNo(): string
    {
        return DB::transaction(function () {
            $prefix = 'WC-' . now()->format('ym');
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $lastClaim = WarrantyClaim::withTrashed()
                ->where('claimNo', 'like', $prefix . '%')
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $lastClaim
                ? ((int) substr($lastClaim->claimNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
        });
    }


    
    //  Methods
    

    public function submit(): void
    {
        if ($this->status !== 'draft') {
            throw new \Exception('Only draft claims can be submitted.');
        }

        if (!$this->warranty->canClaim()) {
            throw new \Exception('Warranty is expired or inactive.');
        }

        $this->status = 'submitted';
        $this->save();
    }

    public function acknowledge(string $vendorTicketNo = null): void
    {
        if ($this->status !== 'submitted') {
            throw new \Exception('Only submitted claims can be acknowledged.');
        }

        $this->status = 'acknowledged';
        $this->vendorTicketNo = $vendorTicketNo;
        $this->acknowledgedDate = Carbon::today();
        $this->save();
    }

    public function startProcessing(): void
    {
        if ($this->status !== 'acknowledged') {
            throw new \Exception('Only acknowledged claims can be marked in process.');
        }

        $this->status = 'in_process';
        $this->save();
    }

    public function complete(string $resolution, float $approvedAmount = 0): void
    {
        if (!in_array($this->status, ['acknowledged', 'in_process'])) {
            throw new \Exception('Claim must be acknowledged or in process to complete.');
        }

        DB::transaction(function () use ($resolution, $approvedAmount) {
            $this->status = 'completed';
            $this->resolution = $resolution;
            $this->approvedAmount = $approvedAmount;
            $this->actualResolutionDate = Carbon::today();
            $this->save();

            // Update warranty totals
            $this->warranty->recordClaim($approvedAmount);
        });
    }

    public function reject(string $reason = null): void
    {
        if ($this->status === 'completed') {
            throw new \Exception('Completed claims cannot be rejected.');
        }

        $this->status = 'rejected';
        $this->resolution = 'rejected';
        $this->vendorRemarks = $reason;
        $this->actualResolutionDate = Carbon::today();
        $this->save();
    }

    public function cancel(): void
    {
        if ($this->status === 'completed') {
            throw new \Exception('Completed claims cannot be cancelled.');
        }

        $this->status = 'cancelled';
        $this->save();
    }
}
