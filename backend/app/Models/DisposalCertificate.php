<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DisposalCertificate extends Model
{
    protected $guarded = [];
     protected $fillable = [
        'certificateNo','disposalId','issuedBy','certificateDate'
    ];

    protected $casts = [
        'certificateDate' => \App\Casts\DateOnlyCast::class
    ];

    public function disposal() { return $this->belongsTo(Disposal::class, 'disposalId'); }
    public function issuedBy() { return $this->belongsTo(User::class, 'issuedBy'); }

    
     public function generate()
    {
       
        $this->certificateNo = 'DC-' . now()->format('Ymd') . '-' . str_pad($this->id, 4, '0', STR_PAD_LEFT);
        $this->save();
    }

    public function getCertificatePdf()
    {
       
        return PDF::loadView('pdf.disposal_certificate', ['certificate' => $this])->stream();
    }
}
