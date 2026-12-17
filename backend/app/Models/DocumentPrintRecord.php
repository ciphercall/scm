<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DocumentPrintRecord extends Model
{
    protected $fillable = [
        'documentType',
        'documentLabel',
        'documentId',
        'documentNumber',
        'companyId',
        'verificationCode',
        'barcodeValue',
        'barcodeFormat',
        'printedById',
        'printedAt',
        'snapshot',
        'meta',
    ];

    protected $casts = [
        'printedAt' => 'datetime',
        'snapshot' => 'array',
        'meta' => 'array',
    ];

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function printedBy()
    {
        return $this->belongsTo(User::class, 'printedById');
    }
}