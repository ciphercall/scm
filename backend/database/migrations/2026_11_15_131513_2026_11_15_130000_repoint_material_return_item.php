<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * One-off data repair: return MR-26110146 (line 2578) was saved against issue
 * item 245 (MI-260800080) instead of item 19779 (MI-261100029, batch
 * B26143-00005). Runs scm:repoint-return-item once, when this migration runs.
 *
 * Set $apply = false to only do a dry run (it rolls back and writes the output
 * to the log) - useful for a first deploy.
 */
return new class extends Migration
{
    private const RETURN_ITEM_ID = 2578;
    private const WRONG_ISSUE_ITEM_ID = 245;
    private const TARGET_ISSUE_ITEM_ID = 19779;

    private bool $apply = true;

    public function up(): void
    {
        // Skip on databases that don't have this exact bad row (dev/staging,
        // or live after it has already been fixed).
        $stillWrong = DB::table('material_return_items')
            ->where('id', self::RETURN_ITEM_ID)
            ->where('issueItemId', self::WRONG_ISSUE_ITEM_ID)
            ->exists();

        if (!$stillWrong) {
            Log::info('repoint_material_return_item_2578: nothing to do, skipped.');

            return;
        }

        $params = [
            'returnItemId' => self::RETURN_ITEM_ID,
            'targetIssueItemId' => self::TARGET_ISSUE_ITEM_ID,
        ];
        if ($this->apply) {
            $params['--apply'] = true;
        }

        $exitCode = Artisan::call('scm:repoint-return-item', $params);

        // The command rolls itself back on any problem. Log the result instead
        // of throwing, so a failed repair never blocks the rest of the deploy.
        Log::log(
            $exitCode === 0 ? 'info' : 'error',
            'repoint_material_return_item_2578 exit=' . $exitCode . "\n" . Artisan::output()
        );
    }

    public function down(): void
    {
        // Data repair - intentionally not reversible.
    }
};