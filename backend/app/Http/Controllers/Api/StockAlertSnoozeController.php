<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\StockAlert;
use App\Services\StockAlertService;
use Illuminate\Http\Request;
class StockAlertSnoozeController extends Controller
{

    protected $service;

    public function __construct(StockAlertService $service)
    {
        $this->service = $service;
    }

    public function snooze(Request $request, $id)
    {
        $alert = StockAlert::findOrFail($id);

        $validated = $request->validate([
            'reason' => 'required|string|min:5',
            'reviewDate' => 'nullable|date|after:today'
        ]);

        $this->service->snoozeAlert($alert, $validated);

        return response()->json(['message' => 'Alert snoozed successfully.']);
    }

    public function reEnable($id)
    {
        $alert = StockAlert::findOrFail($id);
        $this->service->reEnableAlert($alert);

        return response()->json(['message' => 'Alert re-enabled.']);
    }

    public function snoozedIndex()
    {
        return StockAlert::where('isSnoozed', true)->with('product')->get();
    }
}
