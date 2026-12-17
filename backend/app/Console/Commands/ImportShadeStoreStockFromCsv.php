<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;

class ImportShadeStoreStockFromCsv extends Command
{
    protected $signature = 'scm:import-shade-store-stock
                            {csv? : Absolute path to shade_store_stock_import.csv}
                            {--dry-run : Resolve and report without writing}
                            {--company-id= : Company id (defaults to resolved sector company)}
                            {--sector-map= : Manual tab=id pairs e.g. "1-4 Shade=29;5-6 Shad=30"}
                            {--old-id-map= : Excel code=products.id pairs e.g. "G1044=1910"}';

    protected $description = 'Set good available + used in-custody stock from Shade/Shed store CSV (delegates to scm:import-sector-stock)';

    public function handle(): int
    {
        $csv = $this->argument('csv') ?: base_path('storage/app/shade_store_stock_import.csv');

        return $this->call('scm:import-sector-stock', [
            'csv' => $csv,
            '--dry-run' => $this->option('dry-run'),
            '--company-id' => $this->option('company-id'),
            '--sector-map' => $this->option('sector-map'),
            '--old-id-map' => $this->option('old-id-map'),
        ]);
    }
}
