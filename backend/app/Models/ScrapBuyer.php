<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class ScrapBuyer extends Model
{
     use SoftDeletes;
    protected $guarded = [];

    public function sales() { return $this->hasMany(ScrapSale::class, 'buyerId'); }
    public function isActive() { return $this->status === 'active'; }
    public function getTotalPurchases() { return $this->sales()->where('status', 'paid')->sum('totalAmount'); }
}