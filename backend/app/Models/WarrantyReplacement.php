<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WarrantyReplacement extends Model
{
    protected $fillable = [
        'replacementNo', 'warrantyClaimId', 'warrantyId', 'companyId',
        'originalProductId', 'originalSerialNo', 'originalBatchNo',
        'replacementProductId', 'replacementSerialNo', 'replacementBatchNo',
        'replacementDate', 'hasNewWarranty', 'newWarrantyId',
        'status', 'remarks', 'processedBy'
    ];

    // Relationships
    public function warrantyClaim()
    {
        return $this->belongsTo(WarrantyClaim::class, 'warrantyClaimId');
    }

    public function originalProduct()
    {
        return $this->belongsTo(Product::class, 'originalProductId');
    }

    public function replacementProduct()
    {
        return $this->belongsTo(Product::class, 'replacementProductId');
    }

    public function processedBy()
    {
        return $this->belongsTo(User::class, 'processedBy');
    }

    // Methods
    public function process()
    {
        $this->status = 'received_replacement';
        $this->save();

        $this->createStock();
    }

    public function createStock()
    {
        if ($this->replacementProductId) {
            Stock::create([
                'productId' => $this->replacementProductId,
                'quantity' => 1, 
                'uom' => $this->replacementProduct->defaultUom ?? 'pcs',
                'sectorId' => $this->warrantyClaim->company->defaultSectorId
            ]);
        }
    }
}
