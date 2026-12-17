<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ApprovalCapabilityResource;
use App\Services\ApprovalCapabilityService;

class ApprovalCapabilityController extends Controller
{
    public function index(ApprovalCapabilityService $approvalCapabilityService)
    {
        return ApprovalCapabilityResource::collection($approvalCapabilityService->getCatalog());
    }
}