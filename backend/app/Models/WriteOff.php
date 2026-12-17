<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;


class WriteOff extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'writeOffNo','companyId','writeOffType','wastageId','disposalId','productId',
        'writeOffDate','quantity','bookValue','recoveredValue','writeOffAmount',
        'reason','description','journalEntryId','isPosted','status','approvedBy','approvedAt',
        'createdBy','remarks'
    ];

    public function company(){ return $this->belongsTo(Company::class,'companyId'); }
    public function wastage(){ return $this->belongsTo(Wastage::class,'wastageId'); }
    public function disposal(){ return $this->belongsTo(Disposal::class,'disposalId'); }
    public function approvedByUser(){ return $this->belongsTo(User::class,'approvedBy'); }
    public function creator(){ return $this->belongsTo(User::class,'createdBy'); }

    public static function generateWriteOffNo(){
        return 'WOFF-' . now()->format('Ymd') . '-' . strtoupper(Str::random(5));
    }

    public function calculateTotalValue(){
        $this->writeOffAmount=$this->bookValue-$this->recoveredValue;
        $this->save();
    }

    public function submit(){ $this->update(['status'=>'pending_approval']); }
    public function approve($userId){ $this->update(['status'=>'approved','approvedBy'=>$userId,'approvedAt'=>now()]); }
    public function cancel(){ $this->update(['status'=>'cancelled']); }
}
