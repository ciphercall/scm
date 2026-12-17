<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreVendorRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'vendor_category' => $this->filled('vendor_category') ? strtolower((string) $this->input('vendor_category')) : $this->input('vendor_category'),
            'vendor_type' => $this->filled('vendor_type') ? strtolower((string) $this->input('vendor_type')) : $this->input('vendor_type'),
        ]);

        $user = $this->user();
        if (!$user || !$user->hasRolePermission('vendor.financial')) {
            foreach (['credit_limit', 'opening_balance'] as $protectedField) {
                $this->request->remove($protectedField);
                $this->json()->remove($protectedField);
            }
        }
    }

    public function rules(): array
    {
        return [
            'company_id' => 'required|exists:companies,id',
            'vendor_code' => 'nullable|string|max:30',
            'legal_name' => 'required|string|max:255',
            'display_name' => 'required|string|max:255',
            'phone' => 'required|string|required_if:vendor_category,fixed,foreign,foreign',
            'email' => 'nullable|email|required_if:vendor_category,fixed,foreign,',
            'vendor_category' => 'required|in:local,fixed,foreign',
            'vendor_type' => 'required|in:manufacturer,reseller',
            // 'status' => 'required|in:active,inactive,suspended,blacklisted',
            'tin_no' => 'nullable|string|max:50|required_if:vendor_category,fixed,foreign,',
            'vat_no' => 'nullable|string|max:50',
            'bin_no' => 'nullable|string|max:50',
            'trade_license_no' => 'nullable|string|max:80|required_if:vendor_category,fixed,foreign',
            'payment_term_days' => 'nullable|integer|min:0|required_if:vendor_category,fixed,foreign',
            'credit_limit' => 'nullable|numeric|min:0',
            'opening_balance' => 'nullable|numeric',
            'default_currency' => 'nullable|string|size:3|required_if:vendor_category,fixed,foreign',
            'risk_level' => 'nullable|in:low,medium,high',
            'vendor_info' => 'nullable|array',
            'vendor_info.*.contact_name' => 'nullable|string|max:255',
            'vendor_info.*.role' => 'nullable|in:sales,accounts,manager,support,owner',
            'vendor_info.*.alt_phone' => 'nullable|string|max:255',
            'vendor_info.*.bank_name' => 'nullable|string|max:255',
            'vendor_info.*.branch_name' => 'nullable|string|max:255',
            'vendor_info.*.account_name' => 'nullable|string|max:255',
            'vendor_info.*.account_no' => 'nullable|string|max:255',
            'vendor_info.*.routing_no' => 'nullable|string|max:255',
            'vendor_info.*.swift_code' => 'nullable|string|max:255',
            'vendor_info.*.address_line1' => 'nullable|string|max:500',
            'vendor_info.*.address_line2' => 'nullable|string|max:500',
            'vendor_info.*.city' => 'nullable|string|max:255',
            'vendor_info.*.district' => 'nullable|string|max:255',
            'vendor_info.*.postal_code' => 'nullable|string|max:50',
            'vendor_info.*.country_code' => 'nullable|string|size:2',
            'vendor_info.*.zone' => 'nullable|string|max:255',
            'vendor_categories' => 'nullable|array',
            'vendor_categories.*.category_id' => 'nullable|exists:categories,id',
            'vendor_categories.*.product_id' => 'nullable|exists:products,id',
            'vendor_categories.*.vendor_group' => 'nullable|in:manufacturer,reseller',
            'vendor_categories.*.capability_level' => 'nullable|in:standard,premium,strategic',
            'vendor_categories.*.default_lead_days' => 'nullable|integer|min:0',
            'vendor_categories.*.moq' => 'nullable|numeric|min:0',
            'vendor_contracts' => 'nullable|array',
            'vendor_contracts.*.company_id' => 'nullable|exists:companies,id',
            'vendor_contracts.*.contract_no' => 'nullable|string|max:100',
            'vendor_contracts.*.start_date' => 'nullable|date',
            'vendor_contracts.*.end_date' => 'nullable|date|after_or_equal:vendor_contracts.*.start_date',
            'vendor_contracts.*.terms' => 'nullable|string',
            'vendor_contracts.*.sla' => 'nullable|string',
            'vendor_contracts.*.items' => 'nullable|array',
            'vendor_contracts.*.items.*.product_id' => 'nullable|exists:products,id',
            'vendor_contracts.*.items.*.contract_price' => 'nullable|numeric|min:0',
            'vendor_contracts.*.items.*.rebate' => 'nullable|numeric|min:0',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($this->input('vendor_category') !== 'fixed') {
                return;
            }

            $vendorInfoRows = collect($this->input('vendor_info', []))
                ->filter(fn ($row) => is_array($row))
                ->values();

            if ($vendorInfoRows->isEmpty()) {
                $validator->errors()->add('vendor_info', 'Fixed vendors require at least one detailed vendor contact and banking profile.');
                return;
            }

            $primaryInfo = $vendorInfoRows->first();

            foreach (['contact_name', 'bank_name', 'account_name', 'account_no', 'address_line1', 'city', 'country_code'] as $field) {
                if (!filled(data_get($primaryInfo, $field))) {
                    $validator->errors()->add("vendor_info.0.{$field}", 'This field is required when the vendor category is fixed.');
                }
            }
        });
    }
}