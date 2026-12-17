<?php

namespace App\Http\Requests;

use App\Models\ApprovedVendorList;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreApprovedVendorListRequest extends FormRequest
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
    public function rules(): array
    {
        return [
            'vendorId' => 'required|exists:vendors,id',
            'categoryId' => 'nullable|exists:categories,id|required_without_all:productId',
            'productId' => 'nullable|exists:products,id|required_without_all:categoryId',
            'companyId' => 'required|exists:companies,id',
            'approvalDate' => 'required|date',
            'expiryDate' => 'nullable|date|after_or_equal:approvalDate',
            'status' => 'nullable|in:active,suspended,expired,blacklisted',
            'reason' => 'nullable|string',
            'approvedBy' => 'nullable|exists:users,id',
            'createdBy' => 'nullable|exists:users,id',
        ];
    }

    public function messages(): array
    {
        return [
            'vendorId.required' => 'Vendor is required.',
            'companyId.required' => 'Company is required.',
            'approvalDate.required' => 'Approval date is required.',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $vendorId = $this->input('vendorId');
            $companyId = $this->input('companyId');

            if (!$vendorId || !$companyId) {
                return;
            }

            $query = ApprovedVendorList::query()
                ->where('vendorId', $vendorId)
                ->where('companyId', $companyId);

            if ($this->filled('categoryId')) {
                $query->where('categoryId', $this->input('categoryId'));
            } else {
                $query->whereNull('categoryId');
            }

            if ($this->filled('productId')) {
                $query->where('productId', $this->input('productId'));
            } else {
                $query->whereNull('productId');
            }

            $currentId = $this->route('approved_vendor_list')?->id;

            if ($currentId) {
                $query->where('id', '!=', $currentId);
            }

            if ($query->exists()) {
                $validator->errors()->add('vendorId', 'An approved vendor list entry already exists for this vendor/company/category/product combination.');
            }
        });
    }
}
