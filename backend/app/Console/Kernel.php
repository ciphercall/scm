<?php

namespace App\Console;

use App\Jobs\GenerateStockAlertsJob;
use App\Jobs\RefreshScmStockMaterializedViewsJob;
use App\Jobs\SendStockAlertNotificationsJob;
use App\Services\StockAlertService;
use App\Models\Warranty;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Console\Kernel as ConsoleKernel;

class Kernel extends ConsoleKernel
{
    /**
     * Define the application's command schedule.
     */
    protected function schedule(Schedule $schedule): void
    {
        $schedule->command('app:escalate-overdue-approvals')->hourly();
// Phase C perf: keep the two stock-dashboard materialized views fresh.
        // Refresh runs CONCURRENTLY so dashboard reads are never blocked.
        $schedule->job(new RefreshScmStockMaterializedViewsJob())
            ->everyFiveMinutes()
            ->withoutOverlapping();

        
        $schedule->command('stock:apply-monthly-depreciation')->dailyAt('02:00');

        $schedule->job(new GenerateStockAlertsJob())->dailyAt('06:00');
        $schedule->job(new SendStockAlertNotificationsJob())->dailyAt('08:00');

        $schedule->call(function () {
            app(StockAlertService::class)->restoreExpiredSnoozes();
        })->daily();
        $schedule->call(function () {
        Warranty::where('status', 'active')
            ->where('warrantyEndDate', '<', now())
            ->update(['status' => 'expired']);
    })->daily();

        if (config('hrm.sync_enabled')) {
            $schedule->command('scm:sync-sectors-from-hrm')
                ->dailyAt('01:15')
                ->withoutOverlapping();
        }

        // Silent employee + vehicle sync (HRM/Transport) once every 48h.
        $schedule->command('scm:sync-employees-and-vehicles')
            ->cron('0 0 */2 * *')
            ->withoutOverlapping();

        // PCNS: outbox dispatch, reminder re-emits, expiry detector, hub catalog sync.
        // (Declared in routes/console.php as well; withoutOverlapping() dedupes.)
        $schedule->command('pcns:dispatch')->everyFiveSeconds()->withoutOverlapping();
        $schedule->command('pcns:reminders')->everyMinute()->withoutOverlapping();
        $schedule->command('pcns:scan')->hourly()->withoutOverlapping();
        $schedule->command('pcns:sync-catalog')->hourly()->withoutOverlapping();
    }
    
    /**
     * Register the commands for the application.
     */
    protected function commands(): void
    {
        $this->load(__DIR__.'/Commands');

        require base_path('routes/console.php');
    }
}
