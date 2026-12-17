<?php

namespace App\Console\Commands;

use App\Services\WorkflowService;
use Illuminate\Console\Command;

class EscalateOverdueApprovals extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'app:escalate-overdue-approvals';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Escalate overdue workflow approvals';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $count = app(WorkflowService::class)->escalateOverdue();

        $this->info("Escalated {$count} overdue approval(s).");

        return self::SUCCESS;
    }
}
