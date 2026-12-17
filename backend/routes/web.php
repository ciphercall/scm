<?php

use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Web Routes
|--------------------------------------------------------------------------
|
| Here is where you can register web routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "web" middleware group. Make something great!
|
*/

Route::get('/', function () {
    return view('welcome');
});

// Storage diagnostics: tells ops exactly why uploads or images fail
// (missing storage:link, unwritable disk, APP_URL mismatch) instead of
// leaving the frontend to report a CORS/network error.
Route::get('/health/storage', function () {
    \Illuminate\Support\Facades\Artisan::call('storage:health', ['--json' => true]);

    $output = json_decode(trim(\Illuminate\Support\Facades\Artisan::output()), true) ?: [];

    return response()->json($output, ($output['healthy'] ?? false) ? 200 : 503);
});
