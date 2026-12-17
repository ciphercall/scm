<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class DealerRequest extends FormRequest
{
    public function authorize()
    {
        return true; // Change to false if you need authorization
    }

    public function rules()
    {
        return [
            //'dealerCode' => 'required|string|max:255',
            'dealerType' => 'nullable',
            'supplierCode' => 'nullable|string|max:255',
            'vendorType' => 'nullable|in:manufacturer,distributor,retailer,service,importer',
            'tradeName' => 'required|string|max:255',
            'tradeNameBn' => 'nullable|string|max:255',
            'contactPerson' => 'nullable|string|max:255',
            'address' => 'nullable|string|max:255',
            'addressBn' => 'nullable|string|max:255',
            'shippingAddress' => 'nullable|string|max:255',
            'billingAddress' => 'nullable|string',
            //'zone' => 'nullable|string|max:255',
            // 'division' => 'nullable',
            // 'district' => 'nullable',
            // 'upazila' => 'nullable',
            'phone' => 'nullable',
            'alterPhone' => 'nullable',
            'email' => 'nullable',
            'tradeLicenseNo' => 'nullable',
            'tradeLicenseExpiry' => 'nullable|date',
            'tinNo' => 'nullable|string|max:255',
            'vatNo' => 'nullable|string|max:255',
            'binNo' => 'nullable|string|max:255',
            'bankInfo' => 'nullable|array',
            'paymentTerms' => 'nullable|string|max:255',
            'paymentTermDays' => 'nullable|integer|min:0',
            'creditLimit' => 'nullable|numeric|min:0',
            'currentBalance' => 'nullable|numeric|min:0',
            'isApprovedVendor' => 'nullable|boolean',
            'approvalDate' => 'nullable|date',
            'approvedBy' => 'nullable|exists:users,id',
            'rating' => 'nullable|numeric|min:0|max:5',
            'totalOrders' => 'nullable|integer|min:0',
            'totalDeliveries' => 'nullable|integer|min:0',
            'onTimeDeliveryRate' => 'nullable|numeric|min:0|max:100',
            'qualityRating' => 'nullable|numeric|min:0|max:5',
            'defectRate' => 'nullable|numeric|min:0|max:100',
            'averageLeadTime' => 'nullable|integer|min:0',
            'minLeadTime' => 'nullable|integer|min:0',
            'maxLeadTime' => 'nullable|integer|min:0',
            'productCategories' => 'nullable|array',
            'isLocalVendor' => 'nullable|boolean',
            'countryOfOrigin' => 'nullable|string|max:255',
            'primaryContactName' => 'nullable|string|max:255',
            'primaryContactPhone' => 'nullable|string|max:255',
            'primaryContactEmail' => 'nullable|email|max:255',
            'salesContactName' => 'nullable|string|max:255',
            'salesContactPhone' => 'nullable|string|max:255',
            'accountsContactName' => 'nullable|string|max:255',
            'accountsContactPhone' => 'nullable|string|max:255',
            'website' => 'nullable|string|max:255',
            'internalNotes' => 'nullable|string',
            'documents' => 'nullable|array',
            'certifications' => 'nullable|array',
            'dueLimit' => 'nullable|numeric',
            'referenceBy' => 'nullable',
            'openingBalance' => 'nullable',
            'chicksOpeningBalance' => 'nullable',
            'guarantor' => 'nullable',
            'guarantorPerson' => 'nullable',
            'dealerGroup' => 'nullable',
            // 'crBy' => 'nullable|string|max:255',
            // 'appBy' => 'nullable|string|max:255',
            'status' => 'nullable|string|max:255',
        ];
    }


}