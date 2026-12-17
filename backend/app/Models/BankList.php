<?php

namespace App\Models;

use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class BankList extends Model
{
    use HasFactory, HasUserAttribution, SoftDeletes;

    protected $guarded = ['id'];

    public function company()
    {
        return $this->hasOne(Company::class, 'id', 'companyId');
    }

    /** @deprecated Prefer creator(); kept for legacy crBy eager-loads */
    public function createdBy()
    {
        return $this->hasOne(User::class, 'id', 'crBy');
    }
}