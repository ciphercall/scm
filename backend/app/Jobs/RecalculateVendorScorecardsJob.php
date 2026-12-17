<?php

namespace App\Jobs;

use App\Services\VendorScoreService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class RecalculateVendorScorecardsJob implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 900;

    public int $uniqueFor = 300;

    public function __construct(
        public readonly int $companyId,
        public readonly int $productId,
        public readonly ?int $vendorId = null,
        public readonly ?int $userId = null,
    ) {
    }

    public function uniqueId(): string
    {
        return sprintf(
            'vendor-scorecards:%d:%d:%s',
            $this->companyId,
            $this->productId,
            $this->vendorId ?? 'all'
        );
    }

    public function handle(VendorScoreService $vendorScoreService): void
    {
        if ($this->vendorId !== null) {
            $vendorScoreService->buildScorecard(
                $this->companyId,
                $this->vendorId,
                $this->productId,
                $this->userId,
            );

            return;
        }

        $vendorScoreService->getPreferredVendorsForProduct(
            $this->companyId,
            $this->productId,
            $this->userId,
        );
    }
}