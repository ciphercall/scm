<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ScrapBuyer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ScrapBuyerController extends Controller
{
    public function selector(Request $request): JsonResponse
    {
        $query = ScrapBuyer::query()
            ->select(['id', 'buyerCode', 'buyerName', 'status'])
            ->orderBy('buyerName');

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('buyerName', 'ilike', "%{$search}%")
                  ->orWhere('buyerCode', 'ilike', "%{$search}%");
            });
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        return response()->json([
            'message' => 'Success',
            'data' => $query->limit(500)->get(),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $query = ScrapBuyer::query()
            ->select(['id', 'buyerCode', 'buyerName', 'contactPerson', 'phone', 'email', 'status', 'created_at', 'updated_at'])
            ->orderByDesc('created_at');

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('buyerName', 'ilike', "%{$search}%")
                  ->orWhere('buyerCode', 'ilike', "%{$search}%")
                  ->orWhere('contactPerson', 'ilike', "%{$search}%")
                  ->orWhere('phone', 'ilike', "%{$search}%")
                  ->orWhere('email', 'ilike', "%{$search}%");
            });
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        $limit = (int) ($request->input('limit', 15));
        $data  = $query->paginate($limit);

        return response()->json([
            'data' => $data->items(),
            'meta'  => [
                'currentPage' => $data->currentPage(),
                'lastPage'    => $data->lastPage(),
                'perPage'     => $data->perPage(),
                'total'       => $data->total(),
            ],
        ]);
    }

    public function show(ScrapBuyer $scrapBuyer): JsonResponse
    {
        return response()->json($scrapBuyer);
    }

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'buyerName'     => 'required_without:name|string|max:255',
            'name'          => 'required_without:buyerName|string|max:255',
            'contactPerson' => 'nullable|string|max:255',
            'phone'         => 'nullable|string|max:50',
            'email'         => 'nullable|email|max:255',
            'address'       => 'nullable|string|max:500',
        ]);

        $buyer = ScrapBuyer::create(array_merge($request->only([
            'contactPerson', 'phone', 'email', 'address', 'tinNo', 'vatNo', 'bankDetails', 'status',
        ]), [
            'buyerName' => $request->input('buyerName', $request->input('name')),
            'buyerCode' => $request->input('buyerCode', $this->generateBuyerCode()),
            'createdBy' => auth()->id(),
        ]));

        return response()->json($buyer, 201);
    }

    public function update(Request $request, ScrapBuyer $scrapBuyer): JsonResponse
    {
        $request->validate([
            'buyerName'     => 'sometimes|string|max:255',
            'name'          => 'sometimes|string|max:255',
            'contactPerson' => 'nullable|string|max:255',
            'phone'         => 'nullable|string|max:50',
            'email'         => 'nullable|email|max:255',
            'address'       => 'nullable|string|max:500',
        ]);

        $scrapBuyer->update(array_merge($request->only([
            'contactPerson', 'phone', 'email', 'address', 'tinNo', 'vatNo', 'bankDetails', 'status',
        ]), [
            'buyerName' => $request->input('buyerName', $request->input('name', $scrapBuyer->buyerName)),
        ]));

        return response()->json($scrapBuyer);
    }

    public function destroy(ScrapBuyer $scrapBuyer): JsonResponse
    {
        $scrapBuyer->delete();

        return response()->json(['message' => 'Deleted.']);
    }

    private function generateBuyerCode(): string
    {
        $prefix = 'SCB-' . now()->format('ym');
        $last = ScrapBuyer::withTrashed()
            ->where('buyerCode', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->first();

        $number = $last ? ((int) substr($last->buyerCode, strlen($prefix))) + 1 : 1;

        return $prefix . str_pad((string) $number, 4, '0', STR_PAD_LEFT);
    }
}
