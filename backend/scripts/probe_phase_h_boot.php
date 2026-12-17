<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require __DIR__ . '/../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$classes = [
    \App\Services\VendorContractService::class,
    \App\Services\SupplierInvoiceService::class,
    \App\Services\CycleCountService::class,
    \App\Http\Controllers\Api\BomController::class,
];
foreach ($classes as $c) {
    if (!class_exists($c)) { echo "MISSING: $c\n"; exit(1); }
    new \ReflectionClass($c);
}
echo "PHASE_H_BOOT_OK\n";
