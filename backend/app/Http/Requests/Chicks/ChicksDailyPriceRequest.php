<?php

namespace App\Http\Requests\Chicks;

use Illuminate\Foundation\Http\FormRequest;

class ChicksDailyPriceRequest extends FormRequest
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

    public function rules()
{
    // return [
    //     'date' => 'required|date',
    //     'prices' => 'required|array',
    //     'prices.*.productId' => 'required|integer|exists:products,id',
    //     'prices.*.categoryId' => 'required|integer|exists:categories,id',
    //     'prices.*.subCategoryId' => 'required|integer|exists:sub_categories,id',
    //     'prices.*.childCategoryId' => 'required|integer|exists:child_categories,id',
    //     'prices.*.zoneId' => 'required|integer|exists:zones,id',
    //     'prices.*.pCost' => 'required|numeric|min:0',
    //     'prices.*.mrp' => 'required|numeric|min:0',
    //     'prices.*.salePrice' => 'required|numeric|min:0',
    //     'prices.*.productName' => 'nullable|string',
    //     'prices.*.subCategoryName' => 'nullable|string',
    //     'prices.*.childCategoryName' => 'nullable|string',
    //     'prices.*.zoneName' => 'nullable|string',
    // ];


    if ($this->isMethod('post')) {
        // ✅ For create (bulk)
        return [
            // 'date' => 'required|date',
            // 'prices' => 'required|array',
            // 'prices.*.productId' => 'required|integer|exists:products,id',
            // 'prices.*.categoryId' => 'required|integer|exists:categories,id',
            // 'prices.*.subCategoryId' => 'required|integer|exists:sub_categories,id',
            // 'prices.*.childCategoryId' => 'required|integer|exists:child_categories,id',
            // 'prices.*.zoneId' => 'required|integer|exists:zones,id',
            // 'prices.*.pCost' => 'required|numeric|min:0',
            // 'prices.*.mrp' => 'required|numeric|min:0',
            // 'prices.*.salePrice' => 'required|numeric|min:0',
            // 'prices.*.productName' => 'nullable|string',
            // 'prices.*.subCategoryName' => 'nullable|string',
            // 'prices.*.childCategoryName' => 'nullable|string',
            // 'prices.*.zoneName' => 'nullable|string',
        ];
    }

    // ✅ For update (single item)
    return [
        // 'pId' => 'required|integer|exists:products,id',
        // 'cZoneId' => 'required|integer|exists:zones,id',
        // 'categoryId' => 'nullable|integer|exists:categories,id',
        // 'subCategoryId' => 'nullable|integer|exists:sub_categories,id',
        // 'childCategoryId' => 'nullable|integer|exists:child_categories,id',
        // 'pCost' => 'required|numeric|min:0',
        // 'mrp' => 'required|numeric|min:0',
        // 'salePrice' => 'required|numeric|min:0',
        // 'date' => 'required|date',
        // 'status' => 'nullable|in:approved,pending,rejected',
        // 'changeType' => 'nullable|string',
    ];
}

}
