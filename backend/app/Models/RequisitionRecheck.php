<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RequisitionRecheck extends Model
{
    protected $table = 'requisition_rechecks';

    protected $fillable = ['prId', 'quarantineEntryId'];
}
