<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require __DIR__ . '/../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
echo (new \App\Models\QuarantineEntry)->getTable() . PHP_EOL;
echo (new \App\Models\BomVersion)->getTable() . PHP_EOL;
echo (new \App\Models\RepairOrder)->getTable() . PHP_EOL;
echo (new \App\Models\WarrantyClaim)->getTable() . PHP_EOL;
echo (new \App\Models\Warranty)->getTable() . PHP_EOL;
