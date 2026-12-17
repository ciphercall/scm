<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\PaymentDateRule;
use App\Models\SupplierInvoice;
use App\Services\PaymentDateService;

class PaymentDateRuleController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index()
    {
        $rules = PaymentDateRule::query()
            ->with(['vendor', 'category', 'product'])
            ->orderBy('priorityOrder')
            ->get();

        return response()->json($rules);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request)
{
    $ruleCode = $request->input('ruleCode');
    if (!$ruleCode) {
        $nextId = PaymentDateRule::max('id') + 1;
        $ruleCode = strtoupper($request->input('ruleName')) . '-' . str_pad($nextId, 4, '0', STR_PAD_LEFT);
    }

    // Validation
    $data = $request->validate([
        'ruleName' => 'required|string',
        'companyId' => 'required|exists:companies,id',

        'vendorId' => 'nullable|exists:vendors,id',
        'categoryId' => 'nullable|exists:categories,id',
        'productId' => 'nullable|exists:products,id',

        'productType' => 'nullable|string',

        'baseDateType' => 'required|in:grn_date,invoice_date,approval_date',

        'termDays' => 'integer',
        'extraDays' => 'integer',

        'skipHolidays' => 'boolean',
        'skipWeekends' => 'boolean',

        'priorityOrder' => 'integer',
        'description' => 'nullable|string'
    ]);

    //  generate ruleCode
    $data['ruleCode'] = $ruleCode;
    $data['createdBy'] = auth()->id();

    $rule = PaymentDateRule::create($data);

    return response()->json([
        'message' => 'Payment rule created',
        'data' => $rule
    ], 201);
}


    /**
     * Display the specified resource.
     */
    public function show(string $id)
    {
        //
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, $id)
    {

        $rule = PaymentDateRule::findOrFail($id);

        $data = $request->validate([
            'ruleName' => 'sometimes|string',

            'vendorId' => 'nullable|exists:vendors,id',
            'categoryId' => 'nullable|exists:categories,id',
            'productId' => 'nullable|exists:products,id',

            'productType' => 'nullable|string',

            'baseDateType' => 'in:grn_date,invoice_date,approval_date',

            'termDays' => 'integer',
            'extraDays' => 'integer',

            'skipHolidays' => 'boolean',
            'skipWeekends' => 'boolean',

            'priorityOrder' => 'integer',

            'isActive' => 'boolean',

            'description' => 'nullable|string'
        ]);

        $rule->update($data);

        return response()->json([
            'message' => 'Rule updated',
            'data' => $rule
        ]);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(string $id)
    {
        //
    }

    /**
     * POST /api/v2/supplier-invoices/{id}/schedule
     */

    public function createSchedule($id, PaymentDateService $service)
    {

        $invoice = SupplierInvoice::with('grn')->findOrFail($id);

        $schedule = $service->createOrUpdateSchedule($invoice);

        return response()->json([
            'message' => 'Schedule calculated',
            'data' => $schedule
        ]);
    }

    /**
     * GET /api/v2/supplier-invoices/{id}/schedule
     */
    public function getSchedule($id)
    {

        $invoice = SupplierInvoice::with('payableSchedule')
            ->findOrFail($id);

        return response()->json([
            'data' => $invoice->payableSchedule
        ]);
    }
}
