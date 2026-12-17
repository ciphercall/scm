<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreVendorRequest;
use App\Http\Requests\UpdateVendorRequest;
use App\Http\Resources\VendorListResource;
use App\Http\Resources\VendorResource;
use App\Http\Resources\VendorSelectorResource;
use App\Models\Vendor;
use App\Services\SalesVendorLedgerSyncService;
use App\Services\VendorService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class VendorController extends Controller
{
    public function __construct(
        private readonly VendorService $vendorService,
        private readonly SalesVendorLedgerSyncService $salesVendorLedgerSync,
    ) {
    }

    // public function index(Request $request): JsonResponse
    // {
    //     $query = Vendor::query()
    //         ->select([
    //             'id',
    //             'company_id',
    //             'vendor_code',
    //             'legal_name',
    //             'display_name',
    //             'phone',
    //             'email',
    //             'vendor_category',
    //             'vendor_type',
    
    //             'status',
    //             'tin_no',
    //             'vat_no',
    //             'bin_no',
    //             'trade_license_no',
    //             'payment_term_days',
    //             'credit_limit',
    //             'default_currency',
    //             'approval_status',
    //             'risk_level',
    //             'created_by',
    //             'updated_by',
    //             'created_at',
    //             'updated_at',
    //         ])
    //         ->when($request->filled('company_id'), fn ($builder) => $builder->where('company_id', $request->input('company_id')))
    //         ->when($request->filled('vendor_code'), fn ($builder) => $builder->where('vendor_code', 'LIKE', '%' . $request->input('vendor_code') . '%'))
    //         ->when($request->filled('vendor_category'), fn ($builder) => $builder->where('vendor_category', strtolower((string) $request->input('vendor_category'))))
    //         ->when($request->filled('vendor_type'), fn ($builder) => $builder->where('vendor_type', strtolower((string) $request->input('vendor_type'))))
    //         ->when($request->filled('status'), fn ($builder) => $builder->where('status', $request->input('status')))
    //         ->when($request->filled('approval_status'), fn ($builder) => $builder->where('approval_status', $request->input('approval_status')))
    //         ->when($request->filled('risk_level'), fn ($builder) => $builder->where('risk_level', $request->input('risk_level')))
            
    //         // New Direct Filters
    //         ->when($request->filled('vendor_name'), function ($builder) use ($request) {
    //             $name = $request->input('vendor_name');
    //             $builder->where(function ($q) use ($name) {
    //                 $q->where('display_name', 'LIKE', '%' . $name . '%')
    //                   ->orWhere('legal_name', 'LIKE', '%' . $name . '%');
    //             });
    //         })
    //         ->when($request->filled('phone'), fn ($builder) => $builder->where('phone', 'LIKE', '%' . $request->input('phone') . '%'))
    //         ->when($request->filled('email'), fn ($builder) => $builder->where('email', 'LIKE', '%' . $request->input('email') . '%'))

    //         // tax_ref: checks tin_no, vat_no, bin_no, trade_license_no in one param
    //         // used by the frontend duplicate-field check for these registration numbers
    //         ->when($request->filled('tax_ref'), function ($builder) use ($request) {
    //             $val = $request->input('tax_ref');
    //             $builder->where(function ($q) use ($val) {
    //                 $q->where('tin_no',           $val)
    //                   ->orWhere('vat_no',         $val)
    //                   ->orWhere('bin_no',         $val)
    //                   ->orWhere('trade_license_no', $val);
    //             });
    //         })

    //         // New Relational Filters
    //         ->when($request->filled('bank_account_no'), function ($builder) use ($request) {
    //             $builder->whereHas('defaultVendorInfo', function ($q) use ($request) {
    //                 $q->where('account_no', 'LIKE', '%' . $request->input('bank_account_no') . '%');
    //             });
    //         })
    //         ->when($request->filled('contract_no'), function ($builder) use ($request) {
    //             $builder->whereHas('contracts', function ($q) use ($request) {
    //                 $q->where('contract_no', 'LIKE', '%' . $request->input('contract_no') . '%');
    //             });
    //         })
    //         ->when($request->filled('start_date'), function ($builder) use ($request) {
    //             $builder->whereHas('contracts', function ($q) use ($request) {
    //                 $q->whereDate('start_date', '>=', $request->input('start_date'));
    //             });
    //         })
    //         ->when($request->filled('end_date'), function ($builder) use ($request) {
    //             // Assuming contracts table has an end_date column
    //             $builder->whereHas('contracts', function ($q) use ($request) {
    //                 $q->whereDate('end_date', '<=', $request->input('end_date'));
    //             });
    //         })
    //         ->when($request->filled('product_category'), function ($builder) use ($request) {
    //             // Adjust this matching to target your group/capability structure
    //             $builder->whereHas('categoryCapabilities', function ($q) use ($request) {
    //                 $q->where('vendor_group', 'LIKE', '%' . $request->input('product_category') . '%');
    //             });
    //         })

    //         // Global Text Search
    //         ->when($request->filled('search'), function ($builder) use ($request) {
    //             $search = $request->input('search');
    //             $builder->where(function ($searchQuery) use ($search) {
    //                 $searchQuery->where('vendor_code', 'LIKE', '%' . $search . '%')
    //                     ->orWhere('display_name', 'LIKE', '%' . $search . '%')
    //                     ->orWhere('legal_name', 'LIKE', '%' . $search . '%')
    //                     ->orWhere('phone', 'LIKE', '%' . $search . '%')
    //                     ->orWhere('email', 'LIKE', '%' . $search . '%');
    //             });
    //         })
    //         ->with([
    //             'company:id,nameEn',
    //             'defaultVendorInfo:id,vendor_id,bank_name,account_no',
    //             'latestKpi:id,vendor_id,year,month',
    //             'contracts' => function ($q) {
    //                 $q->select('id', 'vendor_id', 'contract_no', 'start_date', 'terms')
    //                     ->orderByDesc('id')
    //                     ->limit(1);
    //             },
    //             'contractItems' => function ($q) {
    //                 $q->select([
    //                     'vendor_contract_items.id',
    //                     'vendor_contract_items.contract_id',
    //                     'vendor_contract_items.product_id',
    //                     'vendor_contract_items.contract_price',
    //                     'vendor_contract_items.rebate',
    //                 ])
    //                     ->orderByDesc('vendor_contract_items.id')
    //                     ->limit(1)
    //                     ->with(['product:id,productName']);
    //             },
    //             'categoryCapabilities' => function ($q) {
    //                 $q->select([
    //                     'id',
    //                     'vendor_id',
    //                     'vendor_group',
    //                     'capability_level',
    //                     'default_lead_days',
    //                     'moq',
    //                 ])->limit(1);
    //             },
    //         ]);

    //     $limit = max(1, min((int) $request->input('limit', 50), 100));
    //     $vendors = $query->latest()->paginate($limit);

    //     return response()->json([
    //         'message' => 'Success!',
    //         'data' => VendorListResource::collection($vendors->getCollection())->resolve($request),
    //         'meta' => $this->paginationMeta($vendors),
    //     ], 200);
    // }

    public function index(Request $request): JsonResponse
    {
        $query = Vendor::query()
            ->when($request->filled('company_id'), fn ($builder) => $builder->where('company_id', $request->input('company_id')))
            ->when($request->filled('vendor_code'), fn ($builder) => $builder->where('vendor_code', 'LIKE', '%' . $request->input('vendor_code') . '%'))
            ->when($request->filled('vendor_category'), fn ($builder) => $builder->where('vendor_category', strtolower((string) $request->input('vendor_category'))))
            ->when($request->filled('vendor_type'), fn ($builder) => $builder->where('vendor_type', strtolower((string) $request->input('vendor_type'))))
            ->when($request->filled('status'), fn ($builder) => $builder->where('status', $request->input('status')))
            ->when($request->filled('approval_status'), fn ($builder) => $builder->where('approval_status', $request->input('approval_status')))
            ->when($request->filled('risk_level'), fn ($builder) => $builder->where('risk_level', $request->input('risk_level')))
            ->when($request->filled('vendor_id'), fn ($builder) => $builder->where('id', $request->input('vendor_id')))

            // Direct Filters
            ->when($request->filled('vendor_name'), function ($builder) use ($request) {
                $name = $request->input('vendor_name');
                $builder->where(function ($q) use ($name) {
                    $q->where('display_name', 'LIKE', '%' . $name . '%')
                      ->orWhere('legal_name', 'LIKE', '%' . $name . '%');
                });
            })
            ->when($request->filled('phone'), fn ($builder) => $builder->where('phone', 'LIKE', '%' . $request->input('phone') . '%'))
            ->when($request->filled('email'), fn ($builder) => $builder->where('email', 'LIKE', '%' . $request->input('email') . '%'))

            // tax_ref check
            ->when($request->filled('tax_ref'), function ($builder) use ($request) {
                $val = $request->input('tax_ref');
                $builder->where(function ($q) use ($val) {
                    $q->where('tin_no',           $val)
                      ->orWhere('vat_no',         $val)
                      ->orWhere('bin_no',         $val)
                      ->orWhere('trade_license_no', $val);
                });
            })

            // Relational Filters
            ->when($request->filled('bank_account_no'), function ($builder) use ($request) {
                $builder->whereHas('defaultVendorInfo', function ($q) use ($request) {
                    $q->where('account_no', 'LIKE', '%' . $request->input('bank_account_no') . '%');
                });
            })
            ->when($request->filled('contract_no'), function ($builder) use ($request) {
                $builder->whereHas('contracts', function ($q) use ($request) {
                    $q->where('contract_no', 'LIKE', '%' . $request->input('contract_no') . '%');
                });
            })
            ->when($request->filled('start_date') || $request->filled('end_date'), function ($builder) use ($request) {
                $builder->whereHas('contracts', function ($q) use ($request) {
                    if ($request->filled('start_date')) {
                        $q->whereDate('start_date', '>=', $request->input('start_date'));
                    }
                    if ($request->filled('end_date')) {
                        $q->whereDate('end_date', '<=', $request->input('end_date'));
                    }
                });
            })
            ->when($request->filled('product_category'), function ($builder) use ($request) {
                $category = $request->input('product_category');
                $builder->whereHas('categoryCapabilities', function ($q) use ($category) {
                    if (is_numeric($category)) {
                        $q->where('category_id', (int) $category);
                    } else {
                        $q->whereHas('category', function ($categoryQuery) use ($category) {
                            $categoryQuery->where('name', 'LIKE', '%' . $category . '%');
                        });
                    }
                });
            })

            // Global Text Search
            ->when($request->filled('search'), function ($builder) use ($request) {
                $search = $request->input('search');
                $builder->where(function ($searchQuery) use ($search) {
                    $searchQuery->where('vendor_code', 'LIKE', '%' . $search . '%')
                        ->orWhere('display_name', 'LIKE', '%' . $search . '%')
                        ->orWhere('legal_name', 'LIKE', '%' . $search . '%')
                        ->orWhere('phone', 'LIKE', '%' . $search . '%')
                        ->orWhere('email', 'LIKE', '%' . $search . '%');
                });
            })
            // Switched to use your complete relationship method matching the show() method
            ->with($this->vendorRelationships());

        $limit = max(1, min((int) $request->input('limit', 500), 500));
        $vendors = $query->latest()->paginate($limit);

        return response()->json([
            'message' => 'Success!',
            // Changed from VendorListResource to VendorResource
            'data' => VendorResource::collection($vendors->getCollection())->resolve($request),
            'meta' => $this->paginationMeta($vendors),
        ], 200);
    }
    public function selector(Request $request): JsonResponse
    {
        $limit = max(1, min((int) $request->input('limit', 500), 500));

        $query = Vendor::query()
            ->select('id', 'vendor_code', 'legal_name', 'display_name', 'vendor_category', 'vendor_type', 'approval_status', 'status', 'company_id')
            ->when($request->filled('company_id'), fn ($builder) => $builder->where('company_id', $request->input('company_id')))
            ->when($request->filled('vendor_code'), fn ($builder) => $builder->where('vendor_code', 'LIKE', '%' . $request->input('vendor_code') . '%'))
            ->when($request->filled('vendor_category'), fn ($builder) => $builder->where('vendor_category', strtolower((string) $request->input('vendor_category'))))
            ->when($request->filled('vendor_type'), fn ($builder) => $builder->where('vendor_type', strtolower((string) $request->input('vendor_type'))))
            ->when($request->filled('status'), fn ($builder) => $builder->where('status', $request->input('status')))
            ->when($request->filled('approval_status'), fn ($builder) => $builder->where('approval_status', $request->input('approval_status')));

        $vendors = $query->latest()->paginate($limit);

        return response()->json([
            'message' => 'Success!',
            'data' => VendorSelectorResource::collection($vendors->getCollection())->resolve($request),
            'meta' => $this->paginationMeta($vendors),
        ], 200);
    }

    /**
     * GET /api/vendors/check-duplicate
     *
     * Checks if a value already exists on another vendor for a given field.
     * Works for: legal_name, display_name, phone, email, tin_no, vat_no, bin_no, trade_license_no
     *
     * Query params:
     *   field      required  One of the 8 supported fields above
     *   value      required  The value to look up (trimmed)
     *   exclude_id optional  Current vendor ID to skip (update mode)
     *
     * Response:
     *   { exists: bool, vendor: VendorObject|null }
     */
    public function checkDuplicate(Request $request): JsonResponse
{
    $request->validate([
        'field' => 'required|in:legal_name,display_name,phone,email,tin_no,vat_no,bin_no,trade_license_no',
        'value' => 'required|string|min:1|max:255',
        'exclude_id' => 'nullable|integer|exists:vendors,id',
    ]);

    $result = $this->vendorService->checkFieldUniqueness(
        field:     $request->input('field'),
        value:     $request->input('value'),
        excludeId: $request->filled('exclude_id') ? (int) $request->input('exclude_id') : null,
    );

    return response()->json($result, 200);
}

    /** @deprecated — kept for backwards compat, calls checkDuplicate internally */
    public function checkNameUniqueness(Request $request): JsonResponse
    {
        $request->merge(['value' => $request->input('name')]);
        return $this->checkDuplicate($request);
    }

    public function store(StoreVendorRequest $request): JsonResponse
    {
        try {
            $vendor = $this->vendorService->createVendor($request->validated());

            // Best-effort sync to the sales (SCM Accounts) payable ledger —
            // the vendor stays saved even when the sales call fails.
            $salesSync = $this->salesVendorLedgerSync->syncOnCreate($vendor);

            return response()->json([
                'message' => 'Vendor created successfully.',
                'data' => new VendorResource($vendor),
                'sales_sync' => $salesSync,
            ], 201);
        } catch (\Throwable $exception) {
            \Illuminate\Support\Facades\Log::error('Vendor creation failed: ' . $exception->getMessage());

            return response()->json([
                'message' => 'Failed to create vendor',
                'error' => $exception->getMessage(),
            ], 500);
        }
    }

    public function show(Vendor $vendor): JsonResponse
    {
        return response()->json([
            'message' => 'Success!',
            'data' => new VendorResource($vendor->load($this->vendorRelationships())),
        ], 200);
    }

    public function getNextVendorId(): JsonResponse
    {
        try {
            return response()->json([
                'next_vendor_id' => (int) (Vendor::max('id') ?? 0) + 1,
            ]);
        } catch (\Throwable $exception) {
            return response()->json([
                'error' => $exception->getMessage(),
            ], 500);
        }
    }

    public function update(UpdateVendorRequest $request, Vendor $vendor): JsonResponse
    {
        try {
            $updatedVendor = $this->vendorService->updateVendor($vendor, $request->validated());

            // Best-effort sync to the sales (SCM Accounts) payable ledger —
            // falls back to create when the sales side has no ledger yet.
            $salesSync = $this->salesVendorLedgerSync->syncOnUpdate($updatedVendor);

            return response()->json([
                'message' => 'Vendor updated successfully',
                'data' => new VendorResource($updatedVendor),
                'sales_sync' => $salesSync,
            ], 200);
        } catch (\Throwable $exception) {
            return response()->json([
                'message' => 'Failed to update Vendor',
                'error' => $exception->getMessage(),
            ], 500);
        }
    }

    // public function destroy(Vendor $vendor): JsonResponse
    // {
    //     $vendor->delete();

    //     return response()->json([
    //         'message' => 'Vendor deleted successfully',
    //     ], 200);
    // }


    // vendor id and vendor ledger id delete 

    public function destroy(Vendor $vendor): JsonResponse
{
    try {
        DB::beginTransaction();

        // Local delete first so FK violations (POs, GRNs...) fail before sales is touched
        $vendor->delete();

        $ledger = $this->salesVendorLedgerSync->syncOnDelete($vendor);

        if (!$ledger['ok']) {
            DB::rollBack();

            return response()->json([
                'message' => $ledger['message'],
                'has_transactions' => $ledger['blocked'],
            ], $ledger['blocked'] ? 422 : 503);
        }

        DB::commit();

        return response()->json([
            'message' => 'Vendor deleted successfully',
            'sales_sync' => $ledger,
        ], 200);
    } catch (\Illuminate\Database\QueryException $e) {
        DB::rollBack();

        return response()->json([
            'message' => 'This vendor is used in other records (PO, GRN, etc.) and cannot be deleted.',
        ], 409);
    } catch (\Throwable $e) {
        DB::rollBack();
        \Illuminate\Support\Facades\Log::error('Vendor delete failed: ' . $e->getMessage());

        return response()->json(['message' => 'Failed to delete vendor', 'error' => $e->getMessage()], 500);
    }
}

    // public function approve($id)
    // {
    //     try {
    //         $vendor = $this->vendorService->approveVendor($id, auth()->id());

    //         if (!$vendor) {
    //             return response()->json(['message' => 'Vendor not found'], 404);
    //         }

    //         return response()->json([
    //             'message' => 'Vendor approved successfully',
    //             'data' => new VendorResource($vendor),
    //         ], 200);
    //     } catch (\Exception $e) {
    //         return response()->json([
    //             'message' => 'An error occurred: ' . $e->getMessage()
    //         ], 500);
    //     }
    // }

    // public function suspend(Request $request, $id)
    // {
    //     try {
    //         $vendor = $this->vendorService->suspendVendor($id, $request->reason ?? null);

    //         if (!$vendor) {
    //             return response()->json(['message' => 'Vendor not found'], 404);
    //         }

    //         return response()->json([
    //             'message' => 'Vendor suspended successfully',
    //             'data' => new VendorResource($vendor),
    //         ], 200);
    //     } catch (\Exception $e) {
    //         return response()->json([
    //             'message' => 'An error occurred: ' . $e->getMessage()
    //         ], 500);
    //     }
    // }

    // public function blacklist(Request $request, $id)
    // {
    //     try {
    //         $vendor = $this->vendorService->blacklistVendor($id, $request->reason ?? null);

    //         if (!$vendor) {
    //             return response()->json(['message' => 'Vendor not found'], 404);
    //         }

    //         return response()->json([
    //             'message' => 'Vendor blacklisted successfully',
    //             'data' => new VendorResource($vendor),
    //         ], 200);
    //     } catch (\Exception $e) {
    //         return response()->json([
    //             'message' => 'An error occurred: ' . $e->getMessage()
    //         ], 500);
    //     }
    // }


    public function statusUpdate(Request $request, $id): JsonResponse
    {
        $vendor = Vendor::find($id);

        if (!$vendor) {
            return response()->json(['message' => 'vendor not found'], 404);
        }

        $vendor->status = $request->status;
        $vendor->save();

        return response()->json([
            'success' => true,
            'message' => 'vendor status changed successfully',
            'data' => new VendorResource($vendor->load(['company', 'defaultVendorInfo', 'latestKpi'])),
        ], 200);
    }


    public function getByCompany($companyId): JsonResponse
    {
        $vendors = Vendor::where('company_id', $companyId)
            ->with($this->vendorRelationships())
            ->where('status', 'active')
            ->where('approval_status', 'approved')
            ->latest()
            ->get();

        if ($vendors->isEmpty()) {
            return response()->json(['message' => 'No vendors found for this company', 'data' => []], 200);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => VendorResource::collection($vendors)
        ], 200);
    }

    public function getPerformanceReport($id)
    {
        try {
            $vendor = Vendor::with(['kpiMonthly', 'contracts'])->find($id);

            if (!$vendor) {
                return response()->json(['message' => 'Vendor not found'], 404);
            }

            $performanceData = $this->vendorService->getPerformanceReport($id);

            return response()->json([
                'message' => 'Success!',
                'data' => $performanceData
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function updateRiskLevel(Request $request, $id)
    {
        try {
            $request->validate([
                'risk_level' => 'required|in:low,medium,high'
            ]);

            $vendor = $this->vendorService->updateRiskLevel($id, $request->risk_level);

            if (!$vendor) {
                return response()->json(['message' => 'Vendor not found'], 404);
            }

            return response()->json([
                'message' => 'Vendor risk level updated successfully',
                'data' => new VendorResource($vendor),
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function getApprovedVendors()
    {
        $vendors = Vendor::where('status', 'active')
            ->where('approval_status', 'approved')
            ->select('id', 'vendor_code', 'display_name', 'company_id', 'vendor_category', 'vendor_type', 'email')
            ->get();

        return response()->json([
            'data' => $vendors
        ], 200);
    }

    public function updateRating($id)
    {
        $rating = $this->vendorService->calculateVendorScore((int) $id);

        if ($rating === null) {
            return response()->json(['message' => 'Vendor not found'], 404);
        }

        return response()->json([
            'message' => 'Vendor rating calculated successfully',
            'data' => ['rating' => $rating],
        ], 200);
    }

    public function autoGenerateVendorCode()
    {
        try {
            $latestId = Vendor::max('id');
            $nextId = $latestId ? $latestId + 1 : 1;
            $newVendorCode = 'VEND-' . date('y') . date('m') . str_pad($nextId, 4, '0', STR_PAD_LEFT);

            return response()->json(['vendor_code' => $newVendorCode], 200);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'Failed to generate vendor code: ' . $e->getMessage()
            ], 500);
        }
    }

    private function vendorRelationships(): array
    {
        return [
            'company',
        'vendorInfo',          // required
        'defaultVendorInfo',
        'categoryCapabilities',
        'contracts',
        'contractItems',
        'contractItems.product',
        'latestKpi',
        'creator',
        'updater',
        ];
    }
}