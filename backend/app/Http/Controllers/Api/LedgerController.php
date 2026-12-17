<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Ledger;
use Illuminate\Http\Request;

class LedgerController extends Controller
{
    public function index(Request $request)
    {
        try {
            $limit = min((int) $request->input('limit', 50), 500);
            $ledgers = Ledger::with(['unit', 'product', 'salesEndpoint'])->latest()->paginate($limit);
            return response()->json([
                'data' => $ledgers->items(),
                'meta' => [
                    'current_page' => $ledgers->currentPage(),
                    'last_page'    => $ledgers->lastPage(),
                    'per_page'     => $ledgers->perPage(),
                    'total'        => $ledgers->total(),
                ],
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve ledgers');
        }
    }

    public function show($id)
    {
        try {
            $ledger = Ledger::with(['unit', 'product', 'salesEndpoint'])->find($id);
            if (!$ledger) {
                return \App\Support\ApiError::notFound('Ledger not found');
            }
            return response()->json(['data' => $ledger], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve ledger');
        }
    }

    public function store(Request $request)
    {
        try {
            $ledger = Ledger::create($request->all());
            return response()->json(['data' => $ledger], 201);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to create ledger');
        }
    }

    public function update(Request $request, $id)
    {
        try {
            $ledger = Ledger::find($id);
            if (!$ledger) {
                return \App\Support\ApiError::notFound('Ledger not found');
            }
            $ledger->update($request->all());
            return response()->json(['data' => $ledger], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to update ledger');
        }
    }

    public function destroy($id)
    {
        try {
            $ledger = Ledger::find($id);
            if (!$ledger) {
                return \App\Support\ApiError::notFound('Ledger not found');
            }
            $ledger->delete();
            return response()->json(['message' => 'Ledger deleted successfully'], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to delete ledger');
        }
    }

    public function getJournal(Request $request)
    {
        try {
            $journal = Ledger::with(['unit', 'product', 'salesEndpoint'])
                ->whereBetween('date', [$request->start_date, $request->end_date])
                ->get();
            return response()->json(['data' => $journal], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to generate journal');
        }
    }

    public function getUnitJournal($unit_id)
    {
        try {
            $unitJournal = Ledger::with(['unit', 'product', 'salesEndpoint'])
                ->where('unit_id', $unit_id)
                ->get();
            return response()->json(['data' => $unitJournal], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve unit journal');
        }
    }

    public function getTransportJournal($transport_id)
    {
        try {
            $transportJournal = Ledger::with(['unit', 'product', 'salesEndpoint'])
                ->where('transport_id', $transport_id)
                ->get();
            return response()->json(['data' => $transportJournal], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve transport journal');
        }
    }
}
