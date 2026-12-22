<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

/*
|--------------------------------------------------------------------------
| Console Routes
|--------------------------------------------------------------------------
|
| This file is where you may define all of your Closure based console
| commands. Each Closure is bound to a command instance allowing a
| simple approach to interacting with each command's IO methods.
|
*/

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('app:escalate-overdue-approvals')->hourly();

/*
|--------------------------------------------------------------------------
| PCNS (notifications)
|--------------------------------------------------------------------------
|
| Commands live in routes/pcns-console.php; the same cadence is also declared
| in app/Console/Kernel.php. withoutOverlapping() keeps the two declarations
| from running the same command twice per tick.
|
*/
require __DIR__.'/pcns-console.php';

Schedule::command('pcns:dispatch')->everyFiveSeconds()->withoutOverlapping();
Schedule::command('pcns:reminders')->everyMinute()->withoutOverlapping();
Schedule::command('pcns:scan')->hourly()->withoutOverlapping();
Schedule::command('pcns:sync-catalog')->hourly()->withoutOverlapping();
