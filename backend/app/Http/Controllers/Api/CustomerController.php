<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Models\Customer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class CustomerController
{
    public function index(Request $request): JsonResponse
    {
        $request->user()->can('customers:view') ?: abort(403, 'Unauthorized action.');

        $query = Customer::query()
            ->where('company_id', $request->user()->company_id);

        if ($request->has('search')) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('code', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        $customers = $query->orderBy('name')->paginate($request->input('per_page', 15));

        return response()->json($customers);
    }

    public function store(Request $request): JsonResponse
    {
        $request->user()->can('customers:create') ?: abort(403, 'Unauthorized action.');

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'code' => ['required', 'string', 'max:255', 'unique:customers,code'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string'],
            'city' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'country' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string'],
            'is_active' => ['boolean'],
        ]);

        $validated['company_id'] = $request->user()->company_id;

        $customer = Customer::create($validated);

        return response()->json($customer, 201);
    }

    public function show(Request $request, Customer $customer): JsonResponse
    {
        $request->user()->can('customers:view') ?: abort(403, 'Unauthorized action.');

        if ($customer->company_id !== $request->user()->company_id) {
            abort(403, 'Unauthorized action.');
        }

        $customer->load(['salesOrders' => function ($q) {
            $q->latest()->limit(10);
        }]);

        return response()->json($customer);
    }

    public function update(Request $request, Customer $customer): JsonResponse
    {
        $request->user()->can('customers:edit') ?: abort(403, 'Unauthorized action.');

        if ($customer->company_id !== $request->user()->company_id) {
            abort(403, 'Unauthorized action.');
        }

        $validated = $request->validate([
            'name' => ['string', 'max:255'],
            'code' => ['string', 'max:255', 'unique:customers,code,' . $customer->id],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string'],
            'city' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'country' => ['nullable', 'string', 'max:100'],
            'postal_code' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string'],
            'is_active' => ['boolean'],
        ]);

        $customer->update($validated);

        return response()->json($customer);
    }

    public function destroy(Request $request, Customer $customer): JsonResponse
    {
        $request->user()->can('customers:delete') ?: abort(403, 'Unauthorized action.');

        if ($customer->company_id !== $request->user()->company_id) {
            abort(403, 'Unauthorized action.');
        }

        $customer->delete();

        return response()->json(['message' => 'Customer deleted successfully']);
    }
}