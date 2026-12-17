<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('users')
            || !Schema::hasTable('approval_capabilities')
            || !Schema::hasTable('user_approval_capabilities')
            || !Schema::hasColumn('users', 'payableApprovalLimit')) {
            return;
        }

        $capabilityId = DB::table('approval_capabilities')
            ->where('key', 'vendor_payment.approval_limit')
            ->value('id');

        if (!$capabilityId) {
            return;
        }

        $users = DB::table('users')
            ->select('id', 'payableApprovalLimit')
            ->whereNotNull('payableApprovalLimit')
            ->get();

        foreach ($users as $user) {
            DB::table('user_approval_capabilities')->updateOrInsert(
                [
                    'userId' => $user->id,
                    'approvalCapabilityId' => $capabilityId,
                    'companyId' => null,
                ],
                [
                    'value' => number_format((float) $user->payableApprovalLimit, 2, '.', ''),
                    'updated_at' => now(),
                    'created_at' => now(),
                ],
            );
        }
    }

    public function down(): void
    {
        if (!Schema::hasTable('users')
            || !Schema::hasTable('approval_capabilities')
            || !Schema::hasTable('user_approval_capabilities')
            || !Schema::hasColumn('users', 'payableApprovalLimit')) {
            return;
        }

        $capabilityId = DB::table('approval_capabilities')
            ->where('key', 'vendor_payment.approval_limit')
            ->value('id');

        if (!$capabilityId) {
            return;
        }

        $assignments = DB::table('user_approval_capabilities')
            ->select('userId', 'value')
            ->where('approvalCapabilityId', $capabilityId)
            ->whereNull('companyId')
            ->get();

        foreach ($assignments as $assignment) {
            DB::table('users')
                ->where('id', $assignment->userId)
                ->update([
                    'payableApprovalLimit' => $assignment->value,
                    'updated_at' => now(),
                ]);
        }
    }
};