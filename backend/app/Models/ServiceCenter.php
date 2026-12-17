<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class ServiceCenter extends Model
{
    use SoftDeletes;
    protected $guarded = [];
    protected $fillable = [
        'name','address','contactPerson','contactNumber',
        'email','status'
    ];

    public function warrantyClaims() { return $this->hasMany(WarrantyClaim::class, 'serviceCenterId'); }
    public function company(){ return $this->belongsTo(Company::class,'companyId'); }
    public function creator(){ return $this->belongsTo(User::class,'createdBy'); }

    public function isActive()
    {
        return $this->status === 'active';
    }

    public function getActiveClaimsCount()
    {
        return $this->warrantyClaims()->where('status', 'in_process')->count();
    }

}