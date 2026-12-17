<?php

namespace App\Traits;

use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

trait HasUserAttribution
{
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, $this->attributionCreatedByColumn());
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, $this->attributionUpdatedByColumn());
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, $this->attributionSubmittedByColumn());
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, $this->attributionApprovedByColumn());
    }

    protected function attributionCreatedByColumn(): string
    {
        return 'createdBy';
    }

    protected function attributionUpdatedByColumn(): string
    {
        return 'updatedBy';
    }

    protected function attributionSubmittedByColumn(): string
    {
        return 'submittedBy';
    }

    protected function attributionApprovedByColumn(): string
    {
        return 'approvedBy';
    }
}
