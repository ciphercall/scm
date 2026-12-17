<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

abstract class ProcurementViewModel extends Model
{
   public $timestamps = false;
    public $incrementing = false;
    protected $guarded = ['*'];

    public function save(array $options = []) { return false; }
    public function delete() { return false; }
}
