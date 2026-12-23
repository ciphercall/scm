<?php

use App\Pcns\Events;
use App\Pcns\Outbox;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
|--------------------------------------------------------------------------
| PCNS console commands
|--------------------------------------------------------------------------
|
| Required from routes/console.php. Registered here (not in app/Console/Commands)
| so the whole integration stays inside routes/pcns*.php + app/Pcns/*.
|
*/

Artisan::command('pcns:reminders', function () {
    if (
        ! config('pcns.enabled')
        || ! Schema::hasTable('pcns_rules')
    ) {
        return 0;
    }
    foreach (Events::all() as $eventKey => $def) {
        if (empty($def['reminder_allowed'])) {
            continue;
        }
        $exists = DB::table('pcns_rules')
            ->where('enabled', true)
            ->where('event_key', $eventKey)
            ->where('reminder_minutes', '>', 0)
            ->exists();
        if (! $exists) {
            continue;
        }
        foreach (Events::reminderCandidates($eventKey) as $row) {
            $record = Events::eventRecord($eventKey, $row->id);
            if (! $record) {
                continue;
            }
            DB::transaction(function () use ($eventKey, $record) {
                Outbox::emit($eventKey, $record, [], true);
            });
        }
    }

    return 0;
});

Artisan::command('pcns:scan', function () {
    if (! config('pcns.enabled')) {
        return 0;
    }
    Events::scan();
    $this->info('PCNS detector scan completed.');

    return 0;
});

Artisan::command('pcns:demo-seed', function () {
    if (app()->environment('production')) {
        $this->error('pcns:demo-seed is not available in production.');

        return 1;
    }
    if (! Schema::hasTable('pcns_notifications')) {
        $this->error('Run php artisan migrate first.');

        return 1;
    }

    // Uses an existing business record — nothing is invented or inserted.
    $candidates = [
        [Events::key('purchase_requisition.submitted'), DB::table('purchase_requisitions')->whereNull('deleted_at')->orderByDesc('id')->value('id')],
        [Events::key('purchase_order.approved'), DB::table('purchase_orders')->whereNull('deleted_at')->orderByDesc('id')->value('id')],
        [Events::key('inventory.low_stock'), DB::table('products')->whereNull('deleted_at')->orderByDesc('id')->value('id')],
    ];
    $target = null;
    foreach ($candidates as [$eventKey, $recordId]) {
        if ($recordId) {
            $target = [$eventKey, (int) $recordId];
            break;
        }
    }
    if (! $target) {
        $this->error('No purchase requisition, purchase order or product found for a demo notification.');

        return 1;
    }

    [$eventKey, $recordId] = $target;
    DB::table('pcns_rules')->where('event_key', $eventKey)->update(['enabled' => true]);
    DB::transaction(function () use ($eventKey, $recordId) {
        $record = Events::eventRecord($eventKey, $recordId);
        if ($record) {
            Outbox::emit($eventKey, $record, ['dedupe_suffix' => 'demo:'.now()->timestamp]);
        }
    });
    $this->info("PCNS demo event queued for {$eventKey} #{$recordId}.");

    return 0;
});
