<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Services\EmployeeSyncService;
use App\Services\VehicleSyncService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class SyncEmployeesAndVehicles extends Command
{
    protected $signature = 'scm:sync-employees-and-vehicles';

    protected $description = 'Scheduled (every 48h) silent sync of employees (HRM) and vehicles (Transport) for all companies';

    public function __construct(
        private readonly EmployeeSyncService $employeeSync,
        private readonly VehicleSyncService $vehicleSync,
    ) {
        parent::__construct();
    }

    public function handle(): int
    {
        $hadFailure = false;

        // Employee sync (global, from HRM)
        try {
            $result = $this->employeeSync->syncFromHrm();
            $this->info('Employee sync: ' . ($result['message'] ?? 'done'));
            Log::info('Scheduled employee sync completed', $result);
        } catch (\Throwable $e) {
            $hadFailure = true;
            $this->error('Employee sync failed: ' . $e->getMessage());
            Log::error('Scheduled employee sync failed', ['error' => $e->getMessage()]);
        }

        // Vehicle sync (per company, from Transport)
        foreach (Company::query()->orderBy('id')->get() as $company) {
            try {
                $result = $this->vehicleSync->syncFromTransport((int) $company->id, null);
                $this->info("Vehicle sync (company #{$company->id}): " . ($result['message'] ?? 'done'));
                Log::info('Scheduled vehicle sync completed', ['companyId' => $company->id] + (is_array($result) ? $result : []));
            } catch (\Throwable $e) {
                $hadFailure = true;
                $this->error("Vehicle sync failed for company #{$company->id}: " . $e->getMessage());
                Log::error('Scheduled vehicle sync failed', ['companyId' => $company->id, 'error' => $e->getMessage()]);
            }
        }

        return $hadFailure ? self::FAILURE : self::SUCCESS;
    }
}