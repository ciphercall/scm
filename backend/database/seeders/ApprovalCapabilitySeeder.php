<?php

namespace Database\Seeders;

use App\Models\ApprovalCapability;
use Illuminate\Database\Seeder;

class ApprovalCapabilitySeeder extends Seeder
{
    public function run(): void
    {
        $catalog = collect(config('approval_capabilities.catalog', []))
            ->filter(fn ($capability) => is_array($capability) && !empty($capability['key']));

        foreach ($catalog as $capability) {
            ApprovalCapability::query()->updateOrCreate(
                ['key' => trim((string) $capability['key'])],
                [
                    'label' => trim((string) ($capability['label'] ?? $capability['key'])),
                    'description' => $capability['description'] ?? null,
                    'parentPermission' => trim((string) ($capability['parent_permission'] ?? '')),
                    'valueType' => trim((string) ($capability['value_type'] ?? 'string')),
                    'aggregationStrategy' => trim((string) ($capability['aggregation_strategy'] ?? 'first')),
                    'scopeType' => $capability['scope_type'] ?? null,
                    'options' => $capability['options'] ?? null,
                    'isActive' => array_key_exists('is_active', $capability) ? (bool) $capability['is_active'] : true,
                ],
            );
        }
    }
}