<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Workflow extends Model
{
    use HasFactory, SoftDeletes;

    protected $guarded = ['id'];

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function steps(): HasMany
    {
        return $this->hasMany(WorkflowStep::class, 'workflowId')->orderBy('stepOrder');
    }

    public function approvals(): HasMany
    {
        return $this->hasMany(WorkflowApproval::class, 'workflowId');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('isActive', true);
    }

    public function scopeByDocumentType(Builder $query, string $documentType): Builder
    {
        return $query->where('documentType', $documentType);
    }

    public function scopeByCompany(Builder $query, int $companyId): Builder
    {
        return $query->where('companyId', $companyId);
    }

    public static function getApplicableWorkflow(string $documentType, ?int $companyId = null): ?self
    {
        return static::query()
            ->active()
            ->byDocumentType($documentType)
            ->when($companyId !== null, function (Builder $query) use ($companyId) {
                $query->where(function (Builder $innerQuery) use ($companyId) {
                    $innerQuery->where('companyId', $companyId)->orWhereNull('companyId');
                })->orderByRaw('case when "companyId" is null then 1 else 0 end');
            })
            ->first();
    }
}
