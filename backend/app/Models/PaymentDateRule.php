<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class PaymentDateRule extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'payment_date_rules';

    protected $fillable = [
        'ruleCode',
        'ruleName',
        'companyId',
        'vendorId',
        'categoryId',
        'productId',
        'productType',
        'baseDateType',
        'termDays',
        'extraDays',
        'skipHolidays',
        'skipWeekends',
        'priorityOrder',
        'isActive',
        'description',
        'createdBy'
    ];

    protected $casts = [
        'skipHolidays' => 'boolean',
        'skipWeekends' => 'boolean',
        'isActive' => 'boolean'
    ];

    /*
    |--------------------------------------------------------------------------
    | Relationships
    |--------------------------------------------------------------------------
    */

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function vendor()
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }

    public function category()
    {
        return $this->belongsTo(Category::class, 'categoryId');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function payableSchedules()
    {
        return $this->hasMany(PayableSchedule::class, 'ruleId');
    }
}