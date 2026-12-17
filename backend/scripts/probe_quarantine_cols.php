<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require __DIR__ . '/../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
foreach (\Illuminate\Support\Facades\DB::select(
    "SELECT column_name FROM information_schema.columns WHERE table_name = 'quarantine_entries' ORDER BY ordinal_position"
) as $r) echo $r->column_name . PHP_EOL;
