<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require __DIR__ . '/../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
// Touch each Phase G class to force the autoloader to compile them.
$classes = [
    \App\Services\VendorReturnService::class,
    \App\Services\RfqService::class,
    \App\Services\WorkOrderService::class,
    \App\Services\WastageService::class,
];
foreach ($classes as $c) {
    if (!class_exists($c)) {
        echo "MISSING: $c\n";
        exit(1);
    }
    new \ReflectionClass($c);
}
echo "PHASE_G_BOOT_OK\n";
