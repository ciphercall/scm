<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreQcInspectionRequest extends FormRequest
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
            'poId' => 'nullable|required_without:grnId|exists:purchase_orders,id',
            'poItemId' => 'nullable|required_without:grnItemId|exists:purchase_order_items,id',
            'grnId' => 'nullable|required_without:poId|exists:goods_receive_notes,id',
            'grnItemId' => 'nullable|required_without:poItemId|exists:grn_items,id',
            'productId' => 'nullable|exists:products,id',
            'companyId' => 'nullable|exists:companies,id',
            'sectorId' => 'nullable|exists:sectors,id',
            'receivedQty' => 'required|numeric|min:0',
            'sampleQty' => 'required|numeric|min:0',
            'photos'   => 'nullable|array', 
            'photos.*' => 'image|mimes:jpeg,png,jpg,gif|max:10240',
            'documents'   => 'nullable|array',
            'documents.*' => 'file|mimes:pdf,doc,docx,zip|max:10240',
            'createdBy' => 'required|exists:users,id',
            'details'                         => 'nullable|array',
            'details.*.moisture'              => 'nullable|numeric|min:0',
            'details.*.fungus'                => 'nullable|numeric|min:0',
            'details.*.packagesQty'           => 'nullable|integer|min:0',
            'details.*.packagesWeight'        => 'nullable|numeric|min:0',
            'details.*.image'                 => 'nullable|image|mimes:jpeg,png,jpg,gif|max:10240',

            // Multiple deduction entries per detail row
            'details.*.deductions'                             => 'nullable|array',
            'details.*.deductions.*.deductionType'              => 'required_with:details.*.deductions.*|in:flat,percentage',
            'details.*.deductions.*.deductionQtyFlat'           => 'nullable|numeric|min:0|required_if:details.*.deductions.*.deductionType,flat',
            'details.*.deductions.*.deductionQtyPercentage'     => 'nullable|numeric|min:0|max:100|required_if:details.*.deductions.*.deductionType,percentage',
            'details.*.deductions.*.source'                     => 'nullable|string|in:moisture,fungus,packaging,manual',
        ];
    }
}
