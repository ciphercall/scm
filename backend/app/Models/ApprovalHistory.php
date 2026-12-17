<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ApprovalHistory extends Model
{
    /** @use HasFactory<\Database\Factories\ApprovalHistoryFactory> */
    use HasFactory;

    protected $table = 'approval_history';

    protected $guarded = ['id'];

    public function actionBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actionByUserId');
    }

    public function workflowApproval(): BelongsTo
    {
        return $this->belongsTo(WorkflowApproval::class, 'workflowApprovalId');
    }
}
