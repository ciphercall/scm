<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require __DIR__ . '/../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$rows = \Illuminate\Support\Facades\DB::select(
    "SELECT matviewname, hasindexes FROM pg_matviews WHERE matviewname IN ('view_scm_stock_sector_summary','view_scm_stock_pressure_points')"
);
foreach ($rows as $r) {
    echo $r->matviewname . ' indexes=' . ($r->hasindexes ? 'yes' : 'no') . PHP_EOL;
}

$idx = \Illuminate\Support\Facades\DB::select(
    "SELECT indexname FROM pg_indexes WHERE tablename IN ('view_scm_stock_sector_summary','view_scm_stock_pressure_points') ORDER BY indexname"
);
foreach ($idx as $i) {
    echo 'idx: ' . $i->indexname . PHP_EOL;
}

// Test refresh job
try {
    (new \App\Jobs\RefreshScmStockMaterializedViewsJob())->handle();
    echo 'REFRESH OK' . PHP_EOL;
} catch (\Throwable $e) {
    echo 'REFRESH FAIL: ' . $e->getMessage() . PHP_EOL;
}

$counts = \Illuminate\Support\Facades\DB::select(
    "SELECT 'sector_summary' AS v, COUNT(*) AS c FROM view_scm_stock_sector_summary UNION ALL SELECT 'pressure_points', COUNT(*) FROM view_scm_stock_pressure_points"
);
foreach ($counts as $c) {
    echo $c->v . ' rows=' . $c->c . PHP_EOL;
}
