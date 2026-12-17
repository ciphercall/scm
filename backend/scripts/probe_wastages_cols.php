<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require __DIR__ . '/../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$rows = \Illuminate\Support\Facades\DB::select(
    "SELECT column_name FROM information_schema.columns WHERE table_name = 'wastages' ORDER BY ordinal_position"
);
foreach ($rows as $r) echo $r->column_name . PHP_EOL;
