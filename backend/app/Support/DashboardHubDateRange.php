<?php

namespace App\Support;

use Carbon\Carbon;
use Illuminate\Http\Request;
use InvalidArgumentException;

class DashboardHubDateRange
{
    /**
     * @return array{startDate: string, endDate: string, companyId: ?int, sectorId: ?int}
     */
    public static function fromRequest(Request $request): array
    {
        $start = $request->input('start_date') ?? $request->input('startDate');
        $end = $request->input('end_date') ?? $request->input('endDate');

        if (!$start || !$end) {
            throw new InvalidArgumentException('start_date and end_date are required.');
        }

        $startDate = Carbon::parse($start)->startOfDay();
        $endDate = Carbon::parse($end)->endOfDay();

        if ($endDate->lt($startDate)) {
            throw new InvalidArgumentException('end_date must be on or after start_date.');
        }

        if ($startDate->diffInDays($endDate) > 366) {
            throw new InvalidArgumentException('Date range cannot exceed 366 days.');
        }

        $companyId = filter_var($request->input('company_id') ?? $request->input('companyId'), FILTER_VALIDATE_INT);
        $sectorId = filter_var($request->input('sector_id') ?? $request->input('sectorId'), FILTER_VALIDATE_INT);

        return [
            'startDate' => $startDate->toDateString(),
            'endDate' => $endDate->toDateString(),
            'companyId' => $companyId && $companyId > 0 ? (int) $companyId : null,
            'sectorId' => $sectorId && $sectorId > 0 ? (int) $sectorId : null,
        ];
    }

    public static function presetRange(string $presetKey): array
    {
        $presets = collect(config('dashboard_hub.presets', []))->keyBy('key');
        $preset = $presets->get($presetKey);

        if (!$preset) {
            $preset = $presets->get('last_7_days', ['days' => 6]);
        }

        $end = Carbon::today();
        $start = (clone $end)->subDays((int) ($preset['days'] ?? 6));

        return [
            'startDate' => $start->toDateString(),
            'endDate' => $end->toDateString(),
        ];
    }
}
