<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require __DIR__ . '/../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$tables = ['bom_versions','districts','upazilas','quarantines','repair_orders','warranties','warranty_claims','designations'];
foreach ($tables as $t) {
    $rows = \Illuminate\Support\Facades\DB::select(
        "SELECT column_name FROM information_schema.columns WHERE table_name = ? ORDER BY ordinal_position", [$t]
    );
    echo "== $t ==\n";
    if (empty($rows)) { echo "  (table missing)\n"; continue; }
    foreach ($rows as $r) echo "  " . $r->column_name . "\n";
}
