<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\Pivot;

class QcDepartmentCategory extends Pivot
{
    protected $table = 'qc_department_categories';

    protected $fillable = [
        'qcDepartmentId',
        'categoryId',
    ];

    public function department()
    {
        return $this->belongsTo(QcDepartment::class, 'qcDepartmentId');
    }

    public function category()
    {
        return $this->belongsTo(Category::class, 'categoryId');
    }
}
