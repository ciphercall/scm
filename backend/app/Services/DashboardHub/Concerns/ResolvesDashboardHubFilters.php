<?php

namespace App\Services\DashboardHub\Concerns;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

trait ResolvesDashboardHubFilters
{
    /**
     * @return array{start_date:string,end_date:string,company_id:?int,sector_id:?int}
     */
    protected function resolveHubFilters(Request $request): array
    {
        $startDate = $request->input('start_date') ?? $request->input('startDate');
        $endDate = $request->input('end_date') ?? $request->input('endDate');

        if (!$startDate || !$endDate) {
            throw ValidationException::withMessages([
                'start_date' => ['start_date and end_date are required.'],
            ]);
        }

        $start = Carbon::parse($startDate)->startOfDay();
        $end = Carbon::parse($endDate)->endOfDay();

        if ($end->lt($start)) {
            throw ValidationException::withMessages([
                'end_date' => ['end_date must be on or after start_date.'],
            ]);
        }

        $maxSpan = (int) config('dashboard_hub.max_date_span_days', 366);
        if ($start->diffInDays($end) > $maxSpan) {
            throw ValidationException::withMessages([
                'end_date' => ["Date range cannot exceed {$maxSpan} days."],
            ]);
        }

        $companyId = $request->filled('company_id')
            ? (int) $request->input('company_id')
            : ($request->filled('companyId') ? (int) $request->input('companyId') : null);

        $sectorId = $request->filled('sector_id')
            ? (int) $request->input('sector_id')
            : ($request->filled('sectorId') ? (int) $request->input('sectorId') : null);

        $userCompanyId = $request->user()?->companyId;
        if (is_numeric($userCompanyId)) {
            $companyId = (int) $userCompanyId;
        }

        return [
            'start_date' => $start->toDateString(),
            'end_date' => $end->toDateString(),
            'company_id' => $companyId,
            'sector_id' => $sectorId,
        ];
    }

    /**
     * @param  array{start_date:string,end_date:string,company_id:?int,sector_id:?int}  $filters
     * @return array<string,mixed>
     */
    protected function toWorkspaceFilters(array $filters): array
    {
        return [
            'startDate' => $filters['start_date'],
            'endDate' => $filters['end_date'],
            'companyId' => $filters['company_id'],
            'sectorId' => $filters['sector_id'],
        ];
    }
}
