<?php

namespace App\Jobs;

use App\Services\StockAlertService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class SendStockAlertNotificationsJob implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 900;

    public int $uniqueFor = 300;

    public function __construct(public readonly ?int $companyId = null)
    {
    }

    public function uniqueId(): string
    {
        return 'stock-alert-notifications:' . ($this->companyId ?? 'all');
    }

    public function handle(StockAlertService $stockAlertService): void
    {
        $stockAlertService->sendAlertNotifications($this->companyId);
    }
}