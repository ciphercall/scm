<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProcessPurchaseRequisitionPlanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $allowedActions = [
            'purchase',
            'decline',
            'transfer',
            'partial_purchase',
            'partial_transfer',
        ];

        $requestPlans = collect($this->input('requestPlans', []))
            ->map(function ($plan) use ($allowedActions) {
                $action = $plan['action'] ?? null;
                if (! in_array($action, $allowedActions, true)) {
                    $action = 'purchase';
                }

                $purchaseQty = $plan['purchaseQty'] ?? 0;
                $groupPurchaseQty = $plan['groupPurchaseQty'] ?? null;
                $requestItemIds = collect($plan['requestItemIds'] ?? [])
                    ->map(fn ($id) => (int) $id)
                    ->filter(fn ($id) => $id > 0)
                    ->unique()
                    ->values()
                    ->all();

                if ($action === 'decline' || in_array($action, ['transfer', 'partial_purchase', 'partial_transfer'], true)) {
                    $purchaseQty = 0;
                    $groupPurchaseQty = null;
                }

                return [
                    'requestItemId' => $plan['requestItemId'] ?? null,
                    'requestItemIds' => $requestItemIds ?: null,
                    'selected' => filter_var($plan['selected'] ?? false, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ?? false,
                    'action' => $action,
                    'purchaseQty' => $purchaseQty,
                    'groupPurchaseQty' => $groupPurchaseQty,
                    'remarks' => array_key_exists('remarks', $plan) ? $plan['remarks'] : null,
                ];
            })
            ->all();

        $directProductPlans = collect($this->input('directProductPlans', []))
            ->map(function ($plan) {
                $action = $plan['action'] ?? 'purchase';
                if ($action !== 'purchase') {
                    $action = 'purchase';
                }

                return [
                    'productId' => $plan['productId'] ?? null,
                    'selected' => filter_var($plan['selected'] ?? false, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ?? false,
                    'action' => $action,
                    'purchaseQty' => $plan['purchaseQty'] ?? 0,
                    'groupPurchaseQty' => $plan['groupPurchaseQty'] ?? null,
                    'remarks' => array_key_exists('remarks', $plan) ? $plan['remarks'] : null,
                    'sourceSectorId' => $plan['sourceSectorId'] ?? null,
                ];
            })
            ->all();

        $this->merge([
            'validUntil' => $this->filled('validUntil') ? $this->input('validUntil') : null,
            'requestPlans' => $requestPlans,
            'directProductPlans' => $directProductPlans,
        ]);
    }

    public function rules(): array
    {
        return [
            'referenceMainSectorId' => [
                'required',
                'integer',
                Rule::exists('sectors', 'id')->whereNull('deleted_at'),
            ],
            'prType' => 'required|in:standard,urgent,blanket,contract',
            'priority' => 'required|in:low,medium,high,urgent',
            'prDate' => 'required|date',
            'requiredDate' => 'required|date|after_or_equal:prDate',
            'validUntil' => 'nullable|date|after:requiredDate',
            'title' => 'nullable|string|max:255',
            'justification' => 'nullable|string|max:2000',
            'termsConditions' => 'nullable|string',
            'note' => 'nullable|string|max:1000',
            'requestPlans' => 'nullable|array',
            'requestPlans.*.requestItemId' => 'required|exists:product_request_items,id',
            'requestPlans.*.requestItemIds' => 'nullable|array',
            'requestPlans.*.requestItemIds.*' => 'integer|exists:product_request_items,id',
            'requestPlans.*.selected' => 'required|boolean',
            'requestPlans.*.action' => 'required|in:purchase,decline,transfer,partial_purchase,partial_transfer',
            'requestPlans.*.purchaseQty' => 'nullable|numeric|min:0',
            'requestPlans.*.groupPurchaseQty' => 'nullable|numeric|min:0',
            'requestPlans.*.remarks' => 'nullable|string|max:1000',
            'directProductPlans' => 'nullable|array',
            'directProductPlans.*.productId' => 'required|exists:products,id',
            'directProductPlans.*.selected' => 'required|boolean',
            'directProductPlans.*.action' => 'required|in:purchase',
            'directProductPlans.*.purchaseQty' => 'nullable|numeric|min:0',
            'directProductPlans.*.groupPurchaseQty' => 'nullable|numeric|min:0',
            'directProductPlans.*.remarks' => 'nullable|string|max:1000',
            'directProductPlans.*.sourceSectorId' => 'nullable|integer|exists:sectors,id',
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $hasSelectedRequestPlans = collect($this->input('requestPlans', []))
                ->contains(fn ($plan) => ! empty($plan['selected']));

            $hasSelectedDirectPlans = collect($this->input('directProductPlans', []))
                ->contains(fn ($plan) => ! empty($plan['selected']));

            collect($this->input('requestPlans', []))
                ->filter(fn ($plan) => ! empty($plan['selected']))
                ->each(function ($plan, $index) use ($validator) {
                    $action = $plan['action'] ?? null;
                    $qty = (float) ($plan['groupPurchaseQty'] ?? $plan['purchaseQty'] ?? 0);

                    if ($action === 'purchase' && $qty <= 0) {
                        $validator->errors()->add("requestPlans.{$index}.purchaseQty", 'Purchase rows need a purchase quantity greater than zero.');
                    }
                });

            collect($this->input('directProductPlans', []))
                ->filter(fn ($plan) => ! empty($plan['selected']))
                ->each(function ($plan, $index) use ($validator) {
                    $qty = (float) ($plan['groupPurchaseQty'] ?? $plan['purchaseQty'] ?? 0);

                    if ($qty <= 0) {
                        $validator->errors()->add("directProductPlans.{$index}.purchaseQty", 'Direct purchase rows need a purchase quantity greater than zero.');
                    }
                });

            if (! $hasSelectedRequestPlans && ! $hasSelectedDirectPlans) {
                $validator->errors()->add('requestPlans', 'Select at least one request line or direct product.');
            }
        });
    }
}
