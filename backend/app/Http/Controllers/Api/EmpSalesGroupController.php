<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\EmpSalesGroupRequest;
use App\Http\Resources\EmpSalesGroupResource;
use App\Models\EmployeeSalesGroup;
use Illuminate\Http\Request;

class EmpSalesGroupController extends Controller
{
    public function index(Request $request)
    {
        $limit = min((int) $request->input('limit', 50), 500);
        $query = EmployeeSalesGroup::query()->with([
            'managedEmployees',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
        ]);

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($builder) use ($search) {
                $builder->where('groupName', 'like', "%{$search}%")
                    ->orWhere('groupLocation', 'like', "%{$search}%")
                    ->orWhere('note', 'like', "%{$search}%");
            });
        }
        if ($request->filled('groupLeader')) {
            $query->where('groupLeader', $request->input('groupLeader'));
        }
        if ($request->filled('groupSup')) {
            $query->where('groupSup', $request->input('groupSup'));
        }
        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        $groups = $query->latest()->paginate($limit);

        return response()->json([
            'message' => 'Success!',
            'data' => EmpSalesGroupResource::collection($groups),
            'meta' => [
                'current_page' => $groups->currentPage(),
                'last_page'    => $groups->lastPage(),
                'per_page'     => $groups->perPage(),
                'total'        => $groups->total(),
            ],
        ], 200);
    }

    public function store(EmpSalesGroupRequest $request)
    {
        $group = EmployeeSalesGroup::create([
            'groupName' => $request->input('groupName'),
            'groupLocation' => $request->input('groupLocation'),
            'groupLeader' => $request->input('groupLeader'),
            'groupSup' => $request->input('groupSup'),
            'note' => $request->input('note'),
            'status' => $request->input('status'),
            'createdBy' => auth()->id(),
        ]);

        return response()->json([
            'message' => 'EmployeeSalesGroup created successfully',
            'data' => new EmpSalesGroupResource($group->fresh()->load('managedEmployees')),
        ], 200);
    }

    public function show($id)
    {
        $group = EmployeeSalesGroup::with('managedEmployees')->find($id);

        if (!$group) {
            return response()->json([
                'message' => 'EmployeeSalesGroup not found',
                'data' => null,
            ], 404);
        }

        return response()->json([
            'message' => 'Success!',
            'data' => new EmpSalesGroupResource($group),
        ], 200);
    }

    public function update(EmpSalesGroupRequest $request, $id)
    {
        $group = EmployeeSalesGroup::with('managedEmployees')->find($id);

        if (!$group) {
            return response()->json([
                'message' => 'EmployeeSalesGroup not found',
                'data' => null,
            ], 404);
        }

        $group->update([
            'groupName' => $request->input('groupName', $group->groupName),
            'groupLocation' => $request->input('groupLocation', $group->groupLocation),
            'groupLeader' => $request->input('groupLeader', $group->groupLeader),
            'groupSup' => $request->input('groupSup', $group->groupSup),
            'note' => $request->input('note', $group->note),
            'status' => $request->input('status', $group->status),
            'updatedBy' => auth()->id(),
        ]);

        return response()->json([
            'message' => 'EmployeeSalesGroup updated successfully',
            'data' => new EmpSalesGroupResource($group->fresh()->load('managedEmployees')),
        ], 200);
    }

    public function destroy($id)
    {
        $group = EmployeeSalesGroup::find($id);

        if (!$group) {
            return response()->json([
                'message' => 'EmployeeSalesGroup not found',
            ], 404);
        }

        $group->delete();

        return response()->json([
            'message' => 'EmployeeSalesGroup deleted successfully',
        ], 200);
    }

    public function statusUpdate(Request $request, $id)
    {
        $request->validate([
            'status' => 'required|string|max:255',
        ]);

        $group = EmployeeSalesGroup::with('managedEmployees')->find($id);

        if (!$group) {
            return response()->json([
                'message' => 'EmployeeSalesGroup not found',
                'data' => null,
            ], 404);
        }

        $group->update([
            'status' => $request->input('status'),
        ]);

        return response()->json([
            'message' => 'Status updated successfully',
            'data' => new EmpSalesGroupResource($group->fresh()->load('managedEmployees')),
        ], 200);
    }
}
