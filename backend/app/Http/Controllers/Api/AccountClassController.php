<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AccountClassRequest;
use App\Http\Resources\AccountClassResource;
use App\Models\AccountClass;
use Illuminate\Http\Request;

class AccountClassController extends Controller
{

    public function index(Request $request)
    {
        $query = AccountClass::query();
        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($builder) use ($search) {
                $builder->where('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }
        $acc_class = $query
            ->with([
                'creator:id,name,username',
                'updater:id,name,username',
                'submitter:id,name,username',
                'approver:id,name,username',
            ])
            ->latest()
            ->get();

        if($acc_class->isEmpty()){
            return response()->json(['message' => 'No Account Class found'], 200);
        }
        return AccountClassResource::collection($acc_class);
    }


    public function store(AccountClassRequest $request)
    {
        try {
            $acc_class = new AccountClass();
            $acc_class->name = $request->name;
            $acc_class->description = $request->description;
            $acc_class->createdBy = auth()->id();

            $acc_class->save();
            return response()->json([
              'message' => 'Account Class created successfully',
              'data' => new AccountClassResource($acc_class),
            ], 200);
          } catch (\Exception $e) {
            // Handle the exception here
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
          }
      }

    public function show($id)
    {
        $acc_class = AccountClass::find($id);

        if (!$acc_class) {
          return response()->json(['message' => 'Account Class not found'], 404);
        }
        return new AccountClassResource($acc_class);
    }


    public function update(AccountClassRequest $request, $id)
    {
        $acc_class = AccountClass::find($id);

        $acc_class->update([
            'name' => $request->name,
            'description' => $request->description,
            'updatedBy' => auth()->id(),
        ]);

        return response()->json([
            'message' => 'Account Class updated successfully',
            'data' => new AccountClassResource($acc_class),
        ],200);
    }


    public function destroy($id)
    {
        $acc_class = AccountClass::find($id);
        if (!$acc_class) {
            return response()->json(['message' => 'Account Class not found'], 404);
        }

        $acc_class->delete();
        return response()->json([
            'message' => 'Account Class deleted successfully',
        ],200);
    }



    public function getGroupsAndSubGroupsBy(Request $request)
{
    try {
        $id = $request->id;


        $query = AccountClass::with('groups.subGroups');


        if ($id) {
            $request->validate([
                'id' => 'required|integer|exists:account_class,id',
            ]);
            $query->where('id', $id);
        }

        $accountClasses = $query->get();

        if ($accountClasses->isEmpty()) {
            return response()->json(['message' => 'No Account Classes found'], 404);
        }

        $groupsAndSubGroups = $accountClasses->map(function ($accountClass) {
            return [
                'id' => $accountClass->id,
                'name' => $accountClass->name,
                'groups' => $accountClass->groups->map(function ($group) {
                    return [
                        'groupId' => $group->id,
                        'groupName' => $group->name,
                        'subGroups' => $group->subGroups->map(function ($subGroup) {
                            return [
                                'subGroupId' => $subGroup->id,
                                'subGroupName' => $subGroup->name,
                            ];
                        }),
                    ];
                }),
            ];
        });

        return response()->json([
            'data' => $groupsAndSubGroups,
        ], 200);

    } catch (\Exception $e) {
        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to fetch groups and sub-groups');
    }
}



}
