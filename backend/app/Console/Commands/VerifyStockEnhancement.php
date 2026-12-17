<?php

namespace App\Console\Commands;

use App\Models\Permission;
use App\Models\Role;
use App\Models\Stock;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class VerifyStockEnhancement extends Command
{
    protected $signature = 'stock:verify-enhancement';

    protected $description = 'Verify SCM stock management enhancement schema, permissions, routes, and services';

    public function handle(): int
    {
        $failures = 0;

        foreach ([
            'stockCondition',
            'stockPool',
            'acquiredAt',
            'originalUnitCost',
            'bookValue',
            'lastDepreciationAppliedAt',
        ] as $column) {
            if (!Schema::hasColumn('stocks', $column)) {
                $this->error("Missing stocks.{$column}");
                $failures++;
            }
        }

        if (!Schema::hasColumn('products', 'monthlyDepreciationPercent')) {
            $this->error('Missing products.monthlyDepreciationPercent');
            $failures++;
        }

        foreach ([
            'warranty_claim_items',
            'wastage_return_items',
            'stock_custody_assignments',
            'vehicles',
            'sector_stock_policies',
        ] as $table) {
            if (!Schema::hasTable($table)) {
                $this->error("Missing table {$table}");
                $failures++;
            }
        }

        $requiredPermissions = [
            'stock_custody.create',
            'stock_custody.read',
            'stock_custody.return',
            'stock_custody.update',
            'sector_stock.adjust',
            'sector_stock.read',
            'sector_stock.update',
            'vehicle.create',
            'vehicle.read',
            'vehicle.update',
        ];

        $missingPermissions = array_diff(
            $requiredPermissions,
            Permission::query()->whereIn('name', $requiredPermissions)->pluck('name')->all()
        );

        if (!empty($missingPermissions)) {
            $this->error('Missing permissions: ' . implode(', ', $missingPermissions));
            $failures++;
        }

        $adminRoles = Role::query()
            ->whereIn('roleName', ['Admin', 'Super Admin'])
            ->with('permissions:id,name')
            ->get();

        foreach ($adminRoles as $role) {
            $assigned = $role->permissions->pluck('name')->all();
            $missingOnRole = array_diff($requiredPermissions, $assigned);
            if (!empty($missingOnRole)) {
                $this->error("Role {$role->roleName} missing: " . implode(', ', $missingOnRole));
                $failures++;
            }
        }

        $routes = collect(app('router')->getRoutes())->map->uri();

        $routeChecks = [
            'stock/current-snapshot' => false,
            'stock-custody' => false,
            'vehicles' => false,
            'sector-stock' => false,
            'return-to-stock' => false,
        ];

        foreach ($routes as $uri) {
            foreach (array_keys($routeChecks) as $needle) {
                if (str_contains($uri, $needle)) {
                    $routeChecks[$needle] = true;
                }
            }
        }

        foreach ($routeChecks as $needle => $found) {
            if (!$found) {
                $this->error("Route not found containing: {$needle}");
                $failures++;
            }
        }

        $services = [
            \App\Services\StockPoolService::class,
            \App\Services\WarrantyClaimStockService::class,
            \App\Services\CustodyService::class,
        ];

        foreach ($services as $service) {
            if (!class_exists($service)) {
                $this->error("Missing service {$service}");
                $failures++;
            }
        }

        try {
            DB::select('SELECT 1 FROM view_scm_stock_by_pool LIMIT 1');
            $this->info('view_scm_stock_by_pool is queryable.');
        } catch (\Throwable $exception) {
            $this->error('view_scm_stock_by_pool is not available: ' . $exception->getMessage());
            $failures++;
        }

        $stockCount = Stock::query()->count();
        $this->info("Stock rows in database: {$stockCount}");

        if ($failures === 0) {
            $this->info('SCM stock enhancement verification passed.');
            return self::SUCCESS;
        }

        $this->error("SCM stock enhancement verification failed with {$failures} issue(s).");
        return self::FAILURE;
    }
}
