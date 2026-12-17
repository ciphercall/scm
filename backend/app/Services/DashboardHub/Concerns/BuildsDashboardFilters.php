<?php

namespace App\Services\DashboardHub\Concerns;

trait BuildsDashboardFilters
{
    /**
     * @param array{startDate: string, endDate: string, companyId: ?int, sectorId: ?int} $range
     * @return array<string, mixed>
     */
    protected function toWorkspaceFilters(array $range): array
    {
        return [
            'startDate' => $range['startDate'] ?? $range['start_date'] ?? null,
            'endDate' => $range['endDate'] ?? $range['end_date'] ?? null,
            'companyId' => $range['companyId'] ?? $range['company_id'] ?? null,
            'sectorId' => $range['sectorId'] ?? $range['sector_id'] ?? null,
        ];
    }
}
