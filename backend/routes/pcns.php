<?php

use App\Pcns\Controller;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| PCNS routes — /api/v2/pcns/*
|--------------------------------------------------------------------------
|
| Required from routes/api.php inside the `v2` + `jwt.verify` group, so every
| endpoint runs as the authenticated user and never as the hub.
|
*/

Route::prefix('pcns')->group(function () {
    Route::get('context', [Controller::class, 'context']);
    Route::get('socket-token', [Controller::class, 'socket']);
    Route::post('socket-authorize', [Controller::class, 'authorizeSocket']);
    Route::get('inbox/{action?}', [Controller::class, 'inbox'])->where('action', 'unread-count|resolve');
    Route::patch('inbox/{action}', [Controller::class, 'inbox'])->where('action', '[0-9]+/read');
    Route::post('inbox/{action}', [Controller::class, 'inbox'])->where('action', 'read-all');
    Route::get('rules', [Controller::class, 'rules']);
    Route::post('rules', [Controller::class, 'save']);
    Route::patch('rules/{id}', [Controller::class, 'save'])->whereNumber('id');
    Route::post('rules/{id}/preview', [Controller::class, 'preview'])->whereNumber('id');
});
