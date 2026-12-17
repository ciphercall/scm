<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePublicVendorQuotationRequest;
use App\Http\Resources\RfqItemResource;
use App\Http\Resources\VendorQuotationResource;
use App\Services\QuotationService;
use Illuminate\Http\JsonResponse;

class PublicVendorQuotationPortalController extends Controller
{
    public function __construct(private readonly QuotationService $quotationService)
    {
    }

    public function show(string $token): JsonResponse
    {
        $rfqVendor = $this->quotationService->getPortalInvitationByToken($token);
        $rfqVendor->markViewed();
        $rfqVendor->loadMissing(['vendor', 'rfq.company', 'rfq.sector', 'rfq.purchaseRequisition', 'rfq.items.product']);
        $quotation = $this->quotationService->getExistingPortalQuotation($rfqVendor);

        return response()->json([
            'data' => [
                'invitation' => [
                    'status' => $rfqVendor->status,
                    'invitedAt' => $rfqVendor->invitedAt,
                    'sentAt' => $rfqVendor->sentAt,
                    'viewedAt' => $rfqVendor->viewedAt,
                    'respondedAt' => $rfqVendor->respondedAt,
                    'expiresAt' => $rfqVendor->invitationExpiresAt,
                    'serverTime' => now()->toIso8601String(),
                    'emailSentTo' => $rfqVendor->emailSentTo,
                ],
                'vendor' => $rfqVendor->vendor ? [
                    'id' => $rfqVendor->vendor->id,
                    'vendorCode' => $rfqVendor->vendor->vendor_code,
                    'vendor_code' => $rfqVendor->vendor->vendor_code,
                    'displayName' => $rfqVendor->vendor->display_name ?: $rfqVendor->vendor->legal_name ?: $rfqVendor->vendor->vendor_code,
                    'display_name' => $rfqVendor->vendor->display_name ?: $rfqVendor->vendor->legal_name ?: $rfqVendor->vendor->vendor_code,
                    'legalName' => $rfqVendor->vendor->legal_name,
                    'legal_name' => $rfqVendor->vendor->legal_name,
                    'profileCategory' => $rfqVendor->vendor->vendor_category ?: 'local',
                    'vendor_category' => $rfqVendor->vendor->vendor_category ?: 'local',
                    'businessType' => $rfqVendor->vendor->vendor_type ?: 'reseller',
                    'vendor_type' => $rfqVendor->vendor->vendor_type ?: 'reseller',
                    'approvalStatus' => $rfqVendor->vendor->approval_status,
                    'status' => $rfqVendor->vendor->status,
                ] : null,
                'rfq' => [
                    'id' => $rfqVendor->rfq->id,
                    'rfqNo' => $rfqVendor->rfq->rfqNo,
                    'title' => $rfqVendor->rfq->title,
                    'description' => $rfqVendor->rfq->description,
                    'issueDate' => $rfqVendor->rfq->issueDate,
                    'dueDate' => $rfqVendor->rfq->dueDate,
                    'currency' => $rfqVendor->rfq->currency,
                    'instructions' => $rfqVendor->rfq->instructions,
                    'deliveryTerms' => $rfqVendor->rfq->deliveryTerms,
                    'paymentTerms' => $rfqVendor->rfq->paymentTerms,
                    'targetVendorCategory' => $rfqVendor->rfq->targetVendorCategory,
                    'targetVendorType' => $rfqVendor->rfq->targetVendorType,
                    'company' => $rfqVendor->rfq->company ? [
                        'id' => $rfqVendor->rfq->company->id,
                        'name' => $rfqVendor->rfq->company->nameEn,
                    ] : null,
                    'sector' => $rfqVendor->rfq->sector ? [
                        'id' => $rfqVendor->rfq->sector->id,
                        'name' => $rfqVendor->rfq->sector->name,
                    ] : null,
                    'items' => RfqItemResource::collection($rfqVendor->rfq->items),
                ],
                'quotation' => $quotation ? new VendorQuotationResource($quotation) : null,
            ],
        ]);
    }

    public function submit(StorePublicVendorQuotationRequest $request, string $token): JsonResponse
    {
        $rfqVendor = $this->quotationService->getPortalInvitationByToken($token);
        $quotation = $this->quotationService->createOrUpdatePortalQuotation($rfqVendor, $request->validated());

        return response()->json([
            'message' => 'Quotation submitted successfully.',
            'data' => new VendorQuotationResource($quotation->load(['vendor', 'rfq', 'rfqVendor', 'items.product'])),
        ], 201);
    }
}