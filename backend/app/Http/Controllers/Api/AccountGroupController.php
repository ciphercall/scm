<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AccountGroupRequest;
use App\Http\Resources\AccountGroupResource;
use App\Models\AccountGroup;
use Illuminate\Http\Request;


class AccountGroupController extends Controller
{

    public function index(Request $request)
    {
        $query = AccountGroup::query();
        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($builder) use ($search) {
                $builder->where('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }
        if ($request->filled('classId')) {
            $query->where('classId', $request->input('classId'));
        }
        $acc_groups = $query
            ->with([
                'creator:id,name,username',
                'updater:id,name,username',
                'submitter:id,name,username',
                'approver:id,name,username',
            ])
            ->latest()
            ->get();

        if($acc_groups->isEmpty()){
            return response()->json(['message' => 'No Account Group found'], 200);
        }
        return AccountGroupResource::collection($acc_groups);
    }


    public function store(AccountGroupRequest $request)
    {
        try {
            $acc_group = new AccountGroup();
            $acc_group->name = $request->name;
            $acc_group->classId = $request->classId;
            $acc_group->description = $request->description;
            $acc_group->createdBy = auth()->id();

            $acc_group->save();
            return response()->json([
              'message' => 'Account Group created successfully',
              'data' => new AccountGroupResource($acc_group),
            ], 200);
          } catch (\Exception $e) {
            // Handle the exception here
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
          }
      }

    public function show($id)
    {
        $acc_group = AccountGroup::find($id);

        if (!$acc_group) {
          return response()->json(['message' => 'Account Group not found'], 404);
        }
        return new AccountGroupResource($acc_group);
    }


    public function update(AccountGroupRequest $request, $id)
    {
        $acc_group = AccountGroup::find($id);

        $acc_group->update([
            'name' => $request->name,
            'classId' => $request->classId,
            'description' => $request->description,
            'updatedBy' => auth()->id(),
        ]);

        return response()->json([
            'message' => 'Account Group updated successfully',
            'data' => new AccountGroupResource($acc_group),
        ],200);
    }


    public function destroy($id)
    {
        $acc_group = AccountGroup::find($id);
        if (!$acc_group) {
            return response()->json(['message' => 'Account Group not found'], 404);
        }

        $acc_group->delete();
        return response()->json([
            'message' => 'Account Group deleted successfully',
        ],200);
    }
}
