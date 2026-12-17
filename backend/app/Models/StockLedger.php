<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Validation\ValidationException;

class StockLedger extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
    'transactionDate' => \App\Casts\DateOnlyCast::class, 
    'inQty' => 'float',
    'outQty' => 'float',
    'balanceQty' => 'float',
    'unitCost' => 'float',
    'totalCost' => 'float',
    'balanceValue' => 'float',
];

    public function product(): BelongsTo { return $this->belongsTo(Product::class, 'productId'); }
    public function unit(): BelongsTo { return $this->belongsTo(Unit::class, 'uomId'); }
    public function sector(): BelongsTo { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function company(): BelongsTo { return $this->belongsTo(Company::class, 'companyId'); }
    public function stock(): BelongsTo { return $this->belongsTo(Stock::class, 'stockId'); }
    public function vendor(): BelongsTo { return $this->belongsTo(Vendor::class, 'vendorId'); }
    public function customer(): BelongsTo { return $this->belongsTo(Customer::class, 'customerId'); }
    public function department(): BelongsTo { return $this->belongsTo(Sector::class, 'departmentId'); }
    public function project(): BelongsTo { return $this->belongsTo(Project::class, 'projectId'); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'createdBy'); }

    public static function record(array $data): self 
    {
        if (empty($data['referenceNo'])) {
            $data['referenceNo'] = self::resolveReferenceNo($data);
        }

        if (empty($data['referenceNo'])) {
            throw ValidationException::withMessages([
                'referenceNo' => ['A stock ledger reference number is required.'],
            ]);
        }

        if (empty($data['transactionType'])) {
            throw ValidationException::withMessages([
                'transactionType' => ['A stock ledger transaction type is required.'],
            ]);
        }

        $data['transactionDate'] = $data['transactionDate'] ?? now()->toDateString();
        $data['inQty'] = (float) ($data['inQty'] ?? 0);
        $data['outQty'] = (float) ($data['outQty'] ?? 0);
        $data['unitCost'] = (float) ($data['unitCost'] ?? 0);

        $lastLedger = self::query()
            ->where('productId', $data['productId'])
            ->where('sectorId', $data['sectorId'])
            ->latest('id')
            ->first();

        $previousBalanceQty = (float) ($lastLedger?->balanceQty ?? 0);
        $previousBalanceValue = (float) ($lastLedger?->balanceValue ?? 0);
        $movementQty = $data['inQty'] > 0 ? $data['inQty'] : $data['outQty'];

        if (!isset($data['totalCost'])) {
            $data['totalCost'] = $movementQty * $data['unitCost'];
        }

        if (!isset($data['balanceQty'])) {
            $data['balanceQty'] = $previousBalanceQty + $data['inQty'] - $data['outQty'];
        }

        if (!isset($data['balanceValue'])) {
            $data['balanceValue'] = $previousBalanceValue + $data['totalCost'] * ($data['inQty'] > 0 ? 1 : -1);
        }

        if (!isset($data['createdBy'])) {
            $data['createdBy'] = auth()->id() ?? self::resolveCreatedBy($data);
        }

        if (empty($data['createdBy'])) {
            throw ValidationException::withMessages([
                'createdBy' => ['A stock ledger creator is required.'],
            ]);
        }

        return self::create($data);
    }

    private static function resolveReferenceNo(array $data): ?string
    {
        $referenceNo = self::normalizeReferenceNo($data['referenceNo'] ?? null);

        if ($referenceNo !== null) {
            return $referenceNo;
        }

        $document = self::resolveDocument($data);

        if (!$document) {
            return null;
        }

        foreach (['referenceNo', 'documentNo', 'entryNo', 'repairNo', 'saleNo', 'putawayNo', 'grnNo', 'poNo', 'quotationNo', 'rfqNo', 'invoiceNo'] as $field) {
            $resolved = self::normalizeReferenceNo(data_get($document, $field));

            if ($resolved !== null) {
                return $resolved;
            }
        }

        return null;
    }

    private static function resolveCreatedBy(array $data): ?int
    {
        $document = self::resolveDocument($data);

        if (!$document) {
            return null;
        }

        foreach (['createdBy', 'reviewedBy', 'completedBy', 'approvedBy'] as $field) {
            $value = data_get($document, $field);

            if (is_numeric($value) && (int) $value > 0) {
                return (int) $value;
            }
        }

        return null;
    }

    private static function resolveDocument(array $data): ?Model
    {
        $documentType = $data['documentType'] ?? null;
        $documentId = $data['documentId'] ?? null;

        if (!is_string($documentType) || $documentType === '' || empty($documentId) || !class_exists($documentType)) {
            return null;
        }

        if (!is_subclass_of($documentType, Model::class)) {
            return null;
        }

        return $documentType::query()->find($documentId);
    }

    private static function normalizeReferenceNo(mixed $value): ?string
    {
        if (!is_scalar($value)) {
            return null;
        }

        $normalized = trim((string) $value);

        return $normalized !== '' ? $normalized : null;
    }

    public function getDocument(): MorphTo 
    {
        return $this->morphTo(null, 'documentType', 'documentId');
    }

    public function calculateRunningBalance(): float 
    {
        return (float) self::where('productId', $this->productId)
            ->where('id', '<=', $this->id)
            ->sum(\DB::raw('inQty - outQty'));
    }
    
    public static function getLastBalance(int $productId, int $sectorId): float 
    {
        return (float) self::where('productId', $productId)
            ->where('sectorId', $sectorId)
            ->latest()
            ->value('balanceQty') ?? 0;
    }

    public function getNetQuantity(): float
{
    return (float) ($this->inQty - $this->outQty);
}
}

