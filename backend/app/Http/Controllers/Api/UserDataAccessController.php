<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreUserDataAccessRequest;
use App\Http\Resources\UserDataAccessResource;
use App\Models\User;
use App\Models\UserDataAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class UserDataAccessController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(): AnonymousResourceCollection|JsonResponse
    {
        $access = UserDataAccess::query()->with('creator')->latest()->get();

        if ($access->isEmpty()) {
            return response()->json(['message' => 'No data access records found'], 200);
        }

        return UserDataAccessResource::collection($access);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreUserDataAccessRequest $request): JsonResponse
    {
        try {
            $access = UserDataAccess::query()->create([
                'userId' => $request->userId,
                'accessType' => $request->accessType,
                'accessId' => $request->accessId,
                'canView' => $request->canView ?? true,
                'canCreate' => $request->canCreate ?? false,
                'canEdit' => $request->canEdit ?? false,
                'canDelete' => $request->canDelete ?? false,
                'canApprove' => $request->canApprove ?? false,
                'createdBy' => auth()->id() ?? $request->input('createdBy'),
            ]);

            $access->load('creator');

            return response()->json([
                'message' => 'User data access created successfully',
                'data' => new UserDataAccessResource($access),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Display the specified resource.
     */
    public function show(UserDataAccess $userDataAccess): UserDataAccessResource|JsonResponse
    {
        if (!$userDataAccess) {
            return response()->json(['message' => 'User data access not found'], 404);
        }

        $userDataAccess->load('creator');

        return new UserDataAccessResource($userDataAccess);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(StoreUserDataAccessRequest $request, UserDataAccess $userDataAccess): JsonResponse
    {
        try {
            $userDataAccess->update([
                'userId' => $request->userId,
                'accessType' => $request->accessType,
                'accessId' => $request->accessId,
                'canView' => $request->canView ?? $userDataAccess->canView,
                'canCreate' => $request->canCreate ?? $userDataAccess->canCreate,
                'canEdit' => $request->canEdit ?? $userDataAccess->canEdit,
                'canDelete' => $request->canDelete ?? $userDataAccess->canDelete,
                'canApprove' => $request->canApprove ?? $userDataAccess->canApprove,
            ]);

            $userDataAccess->load('creator');

            return response()->json([
                'message' => 'User data access updated successfully',
                'data' => new UserDataAccessResource($userDataAccess),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(UserDataAccess $userDataAccess): JsonResponse
    {
        if (!$userDataAccess) {
            return response()->json(['message' => 'User data access not found'], 404);
        }

        $userDataAccess->delete();

        return response()->json(['message' => 'User data access deleted successfully'], 200);
    }

    public function getUserAccess(User $user): AnonymousResourceCollection|JsonResponse
    {
        $access = UserDataAccess::query()
            ->where('userId', $user->id)
            ->with('creator')
            ->latest()
            ->get();

        if ($access->isEmpty()) {
            return response()->json(['message' => 'No access records found for this user'], 200);
        }

        return UserDataAccessResource::collection($access);
    }
}
