<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class ProductionOutput extends Model
{
    use SoftDeletes;

   protected $fillable = [
    'outputNo', 
    'workOrderId', 
    'companyId', 
    'productId', 
    'sectorId',
    'destinationSectorId',
    'outputDate', 
    'quantity', 
    'goodQty', 
    'rejectQty', 
    'reworkQty', 
    'uom',
    'uomId',
    'conversionFactor',
    'baseGoodQty',
    'baseTotalQty',
    'batchNo', 
    'lotNo', 
    'manufactureDate', 
    'expiryDate',
    'unitCost', 
    'totalCost', 
        'status',
    'remarks',
    'producedBy',
    'verifiedBy',
    'createdBy',
    'updatedBy',
    'submittedBy',
    'approvedBy',
    'isLabourBill',
    'labourId',
    'labourCost',
];

    protected $casts = [
        'outputDate' => \App\Casts\DateOnlyCast::class,
        'outputTime' => 'datetime',
        'manufactureDate' => \App\Casts\DateOnlyCast::class,
        'expiryDate' => \App\Casts\DateOnlyCast::class,
        'verifiedAt' => 'datetime',
        'requiresQc' => 'boolean',
        'isLabourBill' => 'boolean',
        'labourCost' => 'decimal:2',
        'baseGoodQty' => 'decimal:4',
        'baseTotalQty' => 'decimal:4',
    ];

    //  RELATIONSHIPS
   

    public function workOrder()
    {
        return $this->belongsTo(WorkOrder::class, 'workOrderId');
    }

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function destinationSector()
    {
        return $this->belongsTo(Sector::class, 'destinationSectorId');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function unit()
    {
        return $this->belongsTo(Unit::class, 'uomId');
    }

    public function qcInspection()
    {
        return $this->belongsTo(QcInspection::class, 'qcInspectionId');
    }

    public function producedBy()
    {
        return $this->belongsTo(User::class, 'producedBy');
    }

    public function verifiedBy()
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

    public function submitter()
    {
        return $this->belongsTo(User::class, 'submittedBy');
    }

    public function approver()
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    //  generate output no.
   

     public function generateOutputNo(Company $company): string
    {
        $year = now()->format('Y');
        $prefix = "OUT-{$year}-";

        $last = ProductionOutput::where('companyId', $company->id)
            ->where('outputNo', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->first();

        $number = $last ? intval(substr($last->outputNo, -5)) + 1 : 1;

        return $prefix . str_pad($number, 5, '0', STR_PAD_LEFT);
    }

}
