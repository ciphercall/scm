<?php

namespace App\Pcns;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Transactional embedded notifications.
 *
 * `emit()` MUST be called inside the business database transaction: the
 * notification intent commits (or rolls back) with the business change.
 * Each rule match inserts one `pcns_events` audit row and, unless sandbox
 * mode is on, one `pcns_notifications` (inbox) row per resolved recipient in
 * this project's own database. When Reverb realtime is configured, an
 * `inbox.changed` signal is sent to each recipient after the transaction
 * commits.
 */
final class Outbox
{
    /**
     * Cheap pre-flight so hot paths (detectors, bulk jobs) never pay for an
     * outbox evaluation when the integration is off or nobody enabled a rule.
     */
    public static function enabled(string $eventKey): bool
    {
        return config('pcns.enabled')
            && Schema::hasTable('pcns_rules')
            && DB::table('pcns_rules')->where('enabled', true)->where('event_key', $eventKey)->exists();
    }

    public static function emit(string $eventKey, object $record, array $context = [], bool $reminder = false): void
    {
        if (! config('pcns.enabled')) {
            return;
        }
        $def = Events::get($eventKey);
        if (! $def) {
            return;
        }
        if (! Schema::hasTable('pcns_notifications') || ! Schema::hasTable('pcns_events')) {
            logger()->warning('PCNS migration is pending. Run php artisan migrate before enabling the integration.');

            return;
        }
        if (DB::transactionLevel() === 0) {
            throw new \LogicException('PCNS requires the business transaction');
        }
        $recordId = $record->id ?? null;
        if (! $recordId) {
            return;
        }
        $companyRef = Events::companyRef($record);
        $age = 0;
        if (! empty($record->created_at)) {
            $age = max(0, (int) Carbon::parse($record->created_at)->diffInMinutes(now(), false));
        }
        $rules = DB::table('pcns_rules')
            ->where('enabled', true)
            ->where('event_key', $eventKey)
            ->orderByDesc('id')
            ->get();
        $sent = [];
        foreach ($rules as $rule) {
            if ($reminder && (
                ! $rule->reminder_minutes
                || $age < $rule->reminder_minutes
                || ! ($def['reminder_allowed'] ?? false)
            )) {
                continue;
            }
            $conditions = json_decode((string) $rule->conditions_json, true) ?: [];
            if (! Events::matches($eventKey, $record, $conditions)) {
                continue;
            }
            $targets = Access::resolve($rule, $eventKey, $record)->pluck('id')->diff($sent)->values();
            if ($targets->isEmpty()) {
                continue;
            }
            $suffix = $context['dedupe_suffix'] ?? null;
            $window = $reminder
                ? 'reminder:'.intdiv($age, max(1, (int) $rule->reminder_minutes))
                : ($suffix ?: 'initial');
            $key = $rule->id.':'.$recordId.':'.$window;
            if (! DB::table('pcns_dedupe')->insertOrIgnore([
                'dedupe_key' => $key,
                'created_at' => now(),
            ])) {
                continue;
            }
            if (
                $reminder
                && $rule->cooldown
                && DB::table('pcns_dedupe')
                    ->where('dedupe_key', 'like', $rule->id.':'.$recordId.':%')
                    ->where('dedupe_key', '!=', $key)
                    ->where('created_at', '>', now()->subMinutes($rule->cooldown))
                    ->exists()
            ) {
                continue;
            }
            $notification = self::render($rule, $eventKey, $record);
            $eventType = $eventKey;
            if (
                $reminder
                && $rule->escalate_minutes
                && $age >= $rule->escalate_minutes
                && ! empty($def['escalate_event'])
            ) {
                $eventType = $def['escalate_event'];
                $notification['priority'] = 'critical';
            }
            $eventDef = Events::get($eventType) ?? $def;
            $sandbox = (bool) config('pcns.sandbox');
            $actor = auth()->id() ? (string) auth()->id() : null;
            $now = now();
            DB::table('pcns_events')->insert([
                'event_key' => $eventType,
                'schema_version' => (int) $eventDef['schema_version'],
                'record_type' => (string) $eventDef['record_type'],
                'record_id' => (string) $recordId,
                'company_ref' => $companyRef,
                'actor_ref' => $actor,
                'recipient_count' => $targets->count(),
                'status' => $sandbox ? 'sandbox' : 'delivered',
                'occurred_at' => $now,
                'created_at' => $now,
            ]);
            if (! $sandbox) {
                $title = json_encode($notification['title'] ?? [], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
                $body = json_encode($notification['body'] ?? [], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
                $rows = [];
                foreach ($targets as $uid) {
                    $rows[] = [
                        'user_id' => (int) $uid,
                        'event_key' => $eventType,
                        'schema_version' => (int) $eventDef['schema_version'],
                        'record_type' => (string) $eventDef['record_type'],
                        'record_id' => (string) $recordId,
                        'company_ref' => $companyRef,
                        'title' => $title,
                        'body' => $body,
                        'priority' => $notification['priority'],
                        'mandatory' => (bool) ($eventDef['mandatory'] ?? false),
                        'actor_ref' => $actor,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }
                foreach (array_chunk($rows, 500) as $chunk) {
                    DB::table('pcns_notifications')->insert($chunk);
                }
            }
            $sent = array_merge($sent, $targets->all());
        }
        if ($sent && Realtime::enabled()) {
            $recipients = $sent;
            DB::afterCommit(function () use ($recipients) {
                try {
                    Realtime::notify($recipients);
                } catch (Throwable $e) {
                    Log::warning('PCNS realtime notify failed', ['error' => class_basename($e)]);
                }
            });
        }
    }

    /** Render the bilingual title/body for a rule + record. */
    public static function render(object $rule, string $eventKey, object $record): array
    {
        $message = ['priority' => $rule->priority];
        $values = Events::placeholderValues($record);
        foreach (DB::table('pcns_rule_messages')->where('rule_id', $rule->id)->get() as $m) {
            foreach (['title', 'body'] as $field) {
                $message[$field][$m->locale] = strtr((string) $m->$field, $values);
            }
        }

        return $message;
    }
}
