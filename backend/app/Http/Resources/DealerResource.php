<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Resources\Json\JsonResource;

class DealerResource extends JsonResource
{
  use ExposesUserAttribution;

  public function toArray($request)
  {
    $approvedByUser = null;

    if ($this->resource->relationLoaded('approvedByUser')) {
      $approvedByUser = $this->resource->getRelation('approvedByUser');
    } elseif ($this->resource->relationLoaded('approvedBy')) {
      $approvedByUser = $this->resource->getRelation('approvedBy');
    } elseif ($this->resource->relationLoaded('approver')) {
      $approvedByUser = $this->resource->getRelation('approver');
    }

    return [
      'id' => $this->id,
      'dealerCode' => $this->dealerCode,
      'dealerType' => $this->dealerType,
      'tradeName' => $this->tradeName,
      'tradeNameBn' => $this->tradeNameBn,
      'supplierCode' => $this->supplierCode,
      'vendorType' => $this->vendorType,
      'contactPerson' => $this->contactPerson,
      'address' => $this->address,
      'addressBn' => $this->addressBn,
      'shippingAddress' => $this->shippingAddress,
      'billingAddress' => $this->billingAddress,
      'zone' => $this->whenLoaded('zone') ? [
        'id' => $this?->zone?->id,
        'zoneName' => $this?->zone?->zoneName,
        ] : null,
      'division' => $this->whenLoaded('division') ? [
        'id' => $this?->division?->id,
        'name' => $this?->division?->name,
        ] : null,

      'district' => $this->whenLoaded('district') ? [
        'id' => $this?->district?->id,
        'name' => $this?->district?->name,
        ] : null,

     'upazila' => $this->whenLoaded('upazila') ? [
        'id' => $this?->upazila?->id,
        'name' => $this?->upazila?->name,
        ] : null,
      'phone' => $this->phone,
      'alterPhone' => $this->alterPhone,
      'email' => $this->email,
      'tradeLicenseNo' => $this->tradeLicenseNo,
      'tradeLicenseExpiry' => $this->tradeLicenseExpiry,
      'tinNo' => $this->tinNo,
      'vatNo' => $this->vatNo,
      'binNo' => $this->binNo,
      'bankInfo' => $this->bankInfo,
      'paymentTerms' => $this->paymentTerms,
      'paymentTermDays' => $this->paymentTermDays,
      'creditLimit' => $this->creditLimit,
      'currentBalance' => $this->currentBalance,
      'isApprovedVendor' => $this->isApprovedVendor,
      'approvalDate' => $this->approvalDate,
      'approvedBy' => $approvedByUser?->name,
      'rating' => $this->rating,
      'totalOrders' => $this->totalOrders,
      'totalDeliveries' => $this->totalDeliveries,
      'onTimeDeliveryRate' => $this->onTimeDeliveryRate,
      'qualityRating' => $this->qualityRating,
      'defectRate' => $this->defectRate,
      'averageLeadTime' => $this->averageLeadTime,
      'minLeadTime' => $this->minLeadTime,
      'maxLeadTime' => $this->maxLeadTime,
      'productCategories' => $this->productCategories,
      'isLocalVendor' => $this->isLocalVendor,
      'countryOfOrigin' => $this->countryOfOrigin,
      'primaryContactName' => $this->primaryContactName,
      'primaryContactPhone' => $this->primaryContactPhone,
      'primaryContactEmail' => $this->primaryContactEmail,
      'salesContactName' => $this->salesContactName,
      'salesContactPhone' => $this->salesContactPhone,
      'accountsContactName' => $this->accountsContactName,
      'accountsContactPhone' => $this->accountsContactPhone,
      'website' => $this->website,
      'internalNotes' => $this->internalNotes,
      'documents' => $this->documents,
      'certifications' => $this->certifications,
      'isDueable' => $this->isDueable,
      'dueLimit' => $this->dueLimit,
      'referenceBy' => $this->referenceBy,
      'salesPerson' => $this->salesPerson,
      'openingBalance' => $this->openingBalance,
      'chicksOpeningBalance' => $this->chicksOpeningBalance,
      'guarantor' => $this->guarantor,
      'guarantorPerson' => $this->guarantorPerson,
      'guarantorByCheck' => json_decode($this->guarantorByCheck, true),
      'dealerGroup' => $this->dealerGroup,
      'crBy' => $this->createdBy ? $this->createdBy->name : null,
      'appBy' => $approvedByUser?->name,
      'status' => $this->status,
      'created_at' => $this->created_at,
      'updated_at' => $this->updated_at,
      ...$this->legacyAttributionPayload(),
    ];
  }
}