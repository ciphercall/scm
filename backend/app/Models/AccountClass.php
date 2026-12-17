<?php

namespace App\Models;

use App\Traits\HasUserAttribution;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class AccountClass extends Model
{
    use HasFactory, HasUserAttribution, SoftDeletes;

    protected $guarded = ['id'];

    protected $table = 'account_class';

    public function groups()
    {
        return $this->hasMany(AccountGroup::class, 'classId', 'id');
    }
}