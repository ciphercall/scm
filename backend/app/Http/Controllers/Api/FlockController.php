<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\FlockRequest;
use App\Http\Resources\FlockResource;
use App\Models\FlockInfo;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class FlockController extends Controller
{
    /**
     * List flocks (paginated), with optional sector/type/search filters.
     */
    public function index(Request $request)
    {
        $query = FlockInfo::with('sector');

        if ($request->filled('sectorId')) {
            $query->where('sectorId', $request->input('sectorId'));
        }

        if ($request->filled('flockType')) {
            $query->where('flockType', $request->input('flockType'));
        }

        if ($request->filled('breed')) {
            $query->where('breed', 'like', '%' . $request->input('breed') . '%');
        }

        if ($request->filled('chicksType')) {
            $query->where('chicksType', 'like', '%' . $request->input('chicksType') . '%');
        }

        if ($request->filled('startDateFrom')) {
            $query->whereDate('startDate', '>=', $request->input('startDateFrom'));
        }

        if ($request->filled('startDateTo')) {
            $query->whereDate('startDate', '<=', $request->input('startDateTo'));
        }

        if ($request->filled('search')) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search) {
                $q->where('flockName', 'like', "%{$search}%")
                  ->orWhere('breed', 'like', "%{$search}%");
            });
        }

        $flocks = $query->orderByDesc('id')
            ->paginate($request->input('perPage', 15));

        return FlockResource::collection($flocks);
    }

    /**
     * Show a single flock.
     */
    public function show(FlockInfo $flock)
    {
        return new FlockResource($flock->load('sector'));
    }

    /**
     * Create a new flock.
     */
    public function store(FlockRequest $request)
    {
        $data = $request->validated();
        $data['crBy'] = Auth::id();

        $flock = FlockInfo::create($data);

        return (new FlockResource($flock->load('sector')))
            ->response()
            ->setStatusCode(201);
    }

    /**
     * Update an existing flock.
     */
    public function update(FlockRequest $request, FlockInfo $flock)
    {
        $data = $request->validated();
        $data['appBy'] = Auth::id();

        $flock->update($data);

        return new FlockResource($flock->load('sector'));
    }

    /**
     * Delete a flock.
     */
    public function destroy(FlockInfo $flock)
    {
        $flock->delete();

        return response()->json(['message' => 'Flock deleted successfully']);
    }
}