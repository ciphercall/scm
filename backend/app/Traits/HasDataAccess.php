<?php

namespace App\Traits;

use App\Services\DataAccessService;
use Illuminate\Database\Eloquent\Builder;

trait HasDataAccess
{
    public function scopeWithDataAccess(Builder $query, ?int $userId = null): Builder
    {
        $userId = $userId ?? auth()->id();

        if (!$userId) {
            return $query->whereRaw('1 = 0');
        }

        return app(DataAccessService::class)->applyAccessFilter($query, $userId, $this->getAccessType());
    }

    abstract protected function getAccessType(): string;
}
