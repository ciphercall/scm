<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require __DIR__ . '/../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
foreach ([
    \App\Http\Controllers\Api\RoleController::class,
    \App\Http\Controllers\Api\UserController::class,
] as $c) {
    if (!class_exists($c)) { echo "MISSING: $c\n"; exit(1); }
    new \ReflectionClass($c);
}
echo "PHASE_I_BOOT_OK\n";
