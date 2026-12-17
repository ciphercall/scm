<?php

/**
 * Cross-project / Integration HTTP surface.
 * Loaded from the public (no JWT) v2 group in routes/api.php.
 *
 * Controllers: App\Http\Controllers\Api\Integration\
 * Services:    App\Services\Integration\
 * Resources:   App\Http\Resources\Integration\
 * Docs:        docs/INTEGRATION_*.md
 */

use App\Http\Controllers\Api\Integration\TransportCatalogController;
use App\Http\Controllers\Api\Integration\TransportStockController;
use Illuminate\Support\Facades\Route;

Route::prefix('integration')->group(function () {
    Route::get('transport/catalog', [TransportCatalogController::class, 'catalog']);
    Route::get('transport/sector-stock', [TransportStockController::class, 'sectorStock']);
    Route::post('transport/vehicle-stock-issue', [TransportStockController::class, 'storeVehicleIssue']);
});
