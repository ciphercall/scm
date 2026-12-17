<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AccountSubGroupRequest;
use App\Http\Resources\AccountSubGroupResource;
use App\Models\AccountSubGroup;
use Illuminate\Http\Request;

class AccountSubGroupController extends Controller
{

    public function index(Request $request)
    {
        $query = AccountSubGroup::query();
        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($builder) use ($search) {
                $builder->where('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }
        if ($request->filled('groupId')) {
            $query->where('groupId', $request->input('groupId'));
        }
        $acc_sub_groups = $query
            ->with([
                'creator:id,name,username',
                'updater:id,name,username',
                'submitter:id,name,username',
                'approver:id,name,username',
            ])
            ->latest()
            ->get();

        if($acc_sub_groups->isEmpty()){
            return response()->json(['message' => 'No Account SubGroup found'], 200);
        }
        return AccountSubGroupResource::collection($acc_sub_groups);
    }



    public function store(AccountSubGroupRequest $request)
    {
        try {
            $acc_sub_group = new AccountSubGroup();
            $acc_sub_group->name = $request->name;
            $acc_sub_group->groupId = $request->groupId;
            $acc_sub_group->description = $request->description;
            $acc_sub_group->createdBy = auth()->id();

            $acc_sub_group->save();
            return response()->json([
              'message' => 'Account SubGroup created successfully',
              'data' => new AccountSubGroupResource($acc_sub_group),
            ], 200);
          } catch (\Exception $e) {
            // Handle the exception here
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
          }
      }


    public function show($id)
    {
        $acc_sub_group = AccountSubGroup::find($id);

        if (!$acc_sub_group) {
          return response()->json(['message' => 'Account SubGroup not found'], 404);
        }
        return new AccountSubGroupResource($acc_sub_group);
    }


    public function update(AccountSubGroupRequest $request, $id)
    {
        $acc_sub_group = AccountSubGroup::find($id);

        $acc_sub_group->update([
            'name' => $request->name,
            'groupId' => $request->groupId,
            'description' => $request->description,
            'updatedBy' => auth()->id(),
        ]);

        return response()->json([
            'message' => 'Account SubGroup updated successfully',
            'data' => new AccountSubGroupResource($acc_sub_group),
        ],200);
    }


    public function destroy($id)
    {
        $acc_sub_group = AccountSubGroup::find($id);
        if (!$acc_sub_group) {
            return response()->json(['message' => 'Account SubGroup not found'], 404);
        }

        $acc_sub_group->delete();
        return response()->json([
            'message' => 'Account SubGroup deleted successfully',
        ],200);
    }
}
