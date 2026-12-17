<?php

namespace App\Jobs;

use App\Services\ReplenishmentService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class RunReplenishmentJob implements ShouldBeUnique, ShouldQueue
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
        return 'replenishment:' . ($this->companyId ?? 'all');
    }

    public function handle(ReplenishmentService $replenishmentService): void
    {
        $replenishmentService->run($this->companyId);
    }
}