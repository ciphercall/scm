<?php

namespace App\Providers;

use App\Services\AccountsCreditService;
use App\Services\AccountsDebitService;
use App\Services\AddAccountLedgerService;
use App\Models\Stock;
use App\Observers\StockObserver;
use App\Services\InvoiceWisePaymentService;
use Database\Seeders\PermissionSeeder;
use Illuminate\Console\Events\CommandFinished;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(\App\Services\CacheService::class, function ($app) {
            return new \App\Services\CacheService();
        });

        $this->app->singleton(AccountsDebitService::class, function ($app) {
            return new AccountsDebitService();
        });

        $this->app->singleton(AccountsCreditService::class, function ($app) {
            return new AccountsCreditService();
        });

        $this->app->singleton(AddAccountLedgerService::class, function ($app) {
            return new AddAccountLedgerService();
        });

        $this->app->singleton(InvoiceWisePaymentService::class, function ($app) {
            return new InvoiceWisePaymentService();
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Stock::observe(StockObserver::class);

        // Open CORS for public endpoints (no auth) so any internet origin can call them.
        if (! $this->app->runningInConsole() && str_starts_with($this->app->request->getPathInfo(), '/api/v2/public/')) {
            config(['cors.allowed_origins' => ['*']]);
        }

        if (! $this->app->runningInConsole()) {
            return;
        }

        Event::listen(CommandFinished::class, function (CommandFinished $event): void {
            if ($event->exitCode !== 0) {
                return;
            }

            if (! in_array($event->command, ['migrate', 'migrate:fresh'], true)) {
                return;
            }

            if ($event->input->hasParameterOption('--pretend')) {
                return;
            }

            if (! Schema::hasTable('permissions') || ! Schema::hasTable('role_has_permissions')) {
                return;
            }

            app(PermissionSeeder::class)->run();
        });
    }
}
