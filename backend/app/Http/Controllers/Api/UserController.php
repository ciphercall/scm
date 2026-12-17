<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AdminUserRequest;
use App\Http\Resources\UserResource;
use App\Models\Sector;
use App\Models\User;
use App\Models\UserHasRoles;
use App\Models\UserManageProduct;
use App\Models\UserManagesSectors;
use App\Services\ApprovalCapabilityService;
use Illuminate\Http\Request;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Response;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\Rule;
use Spatie\Permission\Models\Role;
use function PHPUnit\Framework\isEmpty;
use App\Traits\UploadAble;


class UserController extends Controller
{
    use  UploadAble;
    public function clear()
    {
        $steps = [];

        Artisan::call('optimize:clear');
        $steps[] = [
            'key' => 'optimize_clear',
            'label' => 'Laravel optimize:clear (config, cache, route, view, event, compiled)',
            'output' => trim(Artisan::output()),
        ];

        return response()->json([
            'success' => true,
            'message' => 'All Laravel caches cleared successfully.',
            'steps' => $steps,
        ], 200);
    }

    // public function allUser()
    // {
    //     try {
    //         $users = User::with(['roles.role', 'sectors.sector'])->latest()->get();
    //         return response()->json(['users' => UserResource::collection($users)]);
    //     } catch (DecryptException $e) {
    //         abort(404);
    //     }
    // }

    /**
     * JWT-only compact user list for form dropdowns (no user.read required).
     * Intentionally omits roles, capabilities, and sector assignments.
     */
    public function selector(Request $request)
    {
        $search = trim((string) $request->input('search', ''));

        $users = User::query()
            ->select('id', 'name', 'username')
            ->when($search !== '', function ($query) use ($search) {
                $query->where(function ($builder) use ($search) {
                    $builder
                        ->where('name', 'ILIKE', '%' . $search . '%')
                        ->orWhere('username', 'ILIKE', '%' . $search . '%');
                });
            })
            ->orderBy('name')
            ->orderBy('username')
            ->limit(500)
            ->get();

        return response()->json([
            'message' => 'Success',
            'data' => $users,
        ], 200);
    }

    public function allUser(Request $request)
    {
        $username = $request->username ?? null;
        $email = $request->email ?? null;
        $employeeId = $request->employeeId ?? null;


        $query = User::with([
            'roles.role',
            'roles2.permissions',
            'roles2.approvalCapabilityAssignments.approvalCapability',
            'roles2.approvalCapabilityAssignments.company',
            'approvalCapabilityAssignments.approvalCapability',
            'approvalCapabilityAssignments.company',
            'sectors.sector',
            'categories.category',
            'updater:id,name,username',
        ])->latest();

        // Filter by username
        if ($username) {
            $query->where('username', 'LIKE', '%' . $username . '%');
        }

        // Filter by email
        if ($email) {
            $query->orWhere('email', $email);
        }

         // Filter by employee
        if ($employeeId) {
            $query->orWhere('employeeId', $employeeId);
        }

        $users = $query->get();

        // Check if any users found
        if ($users->isEmpty()) {
            return response()->json(['message' => 'No User found', 'data' => []], 200);
        }

        // Use the UserResource to transform the data
        $transformedUsers = UserResource::collection($users);

        return response()->json([
            'message' => 'Success!',
            'data' => $transformedUsers
        ], 200);
    }

    public function userFilter(Request $request)
    {
        $isAdmin = $request->isAdmin;
        $isSuperAdmin = $request->isSuperAdmin;
        $employeeId = $request->employeeId;
        $userData =  User::with([
            'roles.role',
            'roles2.permissions',
            'roles2.approvalCapabilityAssignments.approvalCapability',
            'roles2.approvalCapabilityAssignments.company',
            'approvalCapabilityAssignments.approvalCapability',
            'approvalCapabilityAssignments.company',
            'sectors.sector',
            'categories.category',
        ])
            ->where('employeeId', $employeeId)
            ->orWhere('isSuperAdmin', $isSuperAdmin)
            ->orWhere('isAdmin', $isAdmin)->get();
        if ($userData->isEmpty()) {
            return response()->json([
                'message' => 'data not found!'
            ], 200);
        }
        return response()->json([
            'message' => 'data get successfully!',
            'users' => UserResource::collection($userData)
        ]);
    }


    public function getAdminUser($userId)
    {
        try {
            $users = User::with([
                'roles.role',
                'roles2.permissions',
                'roles2.approvalCapabilityAssignments.approvalCapability',
                'roles2.approvalCapabilityAssignments.company',
                'approvalCapabilityAssignments.approvalCapability',
                'approvalCapabilityAssignments.company',
                'sectors.sector',
                'categories.category',
            ])->find($userId);
            return response()->json(new UserResource($users));
        } catch (DecryptException $e) {
            abort(404);
        }
    }

    public function storeAdminUser(Request $request)
    {
        $request->validate([
            'employeeId' => [
                'required',
                'integer',
                Rule::exists('employees', 'id')->whereNull('deleted_at'),
                Rule::unique('users', 'employeeId'),
            ],
        ]);

        $roleIds = $request->roleIds ?? [];
        $sectorIds = $request->sectorIds ?? [];
        $productCategoryIds = $request->productCategoryIds ?? [];
        $hasApprovalCapabilities = $this->hasApprovalCapabilitiesPayload($request);
        $approvalCapabilities = $hasApprovalCapabilities
            ? $this->parseApprovalCapabilitiesPayload($request)
            : [];

        try {
            $user = User::create([
                'name' => $request->name,
                'username' => $request->username,
                'email' => trim(strtolower($request->input('email'))),
                'employeeId' => $request->employeeId,
                'ipAddress' => $request->ipAddress,
                'groupId' => $request->groupId,
                'groupRole' => $request->groupRole,
                'note' => $request->note,
                'status' => 1,
                'password' => Hash::make($request->input('password')),
            ]);

            // Insert into emp_manage_groups table after user created
            \App\Models\EmployeeManageGroup::create([
                'groupId' => $request->groupId,
                'empId' => $request->employeeId,
                'userId' => $user->id,
            ]);

            if ($request->hasFile('image')) {
                $filename = $this->uploadOne($request->image, 300, 300, config('imagepath.user'));
                $user->image = $filename;    // update new filename
                $user->save();
            }

            if ($request->hasFile('signature')) {
                $filename = $this->uploadOne($request->signature, 400, 200, config('imagepath.signature'));
                $user->signature = $filename;    // update new filename
                $user->save();
            }

            // Phase I1 perf: bulk insert pivot rows for roles, sectors, and product categories.
            $now = now();

            $roleRows = [];
            foreach ($roleIds as $role) {
                $roleRows[] = ['userId' => $user->id, 'roleId' => $role, 'created_at' => $now, 'updated_at' => $now];
            }
            if (!empty($roleRows)) {
                UserHasRoles::insert($roleRows);
            }

            $sectorRows = [];
            foreach ($sectorIds as $sectors) {
                $sectorRows[] = ['sectorId' => $sectors, 'userId' => $user->id, 'created_at' => $now, 'updated_at' => $now];
            }
            if (!empty($sectorRows)) {
                UserManagesSectors::insert($sectorRows);
            }

            $categoryRows = [];
            foreach ($productCategoryIds as $categories) {
                $categoryRows[] = ['productCategoryId' => $categories, 'userId' => $user->id, 'created_at' => $now, 'updated_at' => $now];
            }
            if (!empty($categoryRows)) {
                UserManageProduct::insert($categoryRows);
            }

            if ($hasApprovalCapabilities) {
                app(ApprovalCapabilityService::class)->syncUserAssignments($user, $approvalCapabilities);
            }

            return response()->json(['message' => 'User created successfully'], 200);
        } catch (DecryptException $e) {
            abort(404);
        }
    }

    public function updateAdminUser(Request $request, $userId)
    {
        $request->validate([
            'employeeId' => [
                'nullable',
                'integer',
                Rule::exists('employees', 'id')->whereNull('deleted_at'),
                Rule::unique('users', 'employeeId')->ignore($userId),
            ],
        ]);

        $roleIds = $request->input('roleIds', []);
        $sectorIds = $request->input('sectorIds', []);
        $productCategoryIds = $request->input('productCategoryIds', []);
        $hasApprovalCapabilities = $this->hasApprovalCapabilitiesPayload($request);
        $approvalCapabilities = $hasApprovalCapabilities
            ? $this->parseApprovalCapabilitiesPayload($request)
            : [];

        // TODO validate roleIds and sectorIds and productCategoryIds to have integers only
        try {
            $user = User::findOrFail($userId);
            $user->update([
                'name' => $request->name ?? $user->name,
                'username' => $request->username ?? $user->username,
                'isAdmin' => $request->isAdmin ?? $user->isAdmin,
                'email' => $request->email ? trim(strtolower($request->input('email'))) : $user->email,
                'employeeId' => $request->employeeId,
                'ipAddress' => $request->ipAddress,
                'groupId' => $request->groupId,
                'groupRole' => $request->groupRole,
                'note' => $request->note,
                'password' => $request->password ? Hash::make($request->input('password')) : $user->password,
                'updatedBy' => auth()->id(),
            ]);

            // ✅ Add this block next
            $existing = \App\Models\EmployeeManageGroup::where('userId', $user->id)->first();

            if (!$existing) {
                \App\Models\EmployeeManageGroup::create([
                    'groupId' => $request->groupId,
                    'empId' => $request->employeeId,
                    'userId' => $user->id,
                ]);
            } else {
                if (
                    $existing->groupId != $request->groupId ||
                    $existing->empId != $request->employeeId
                ) {
                    $existing->update([
                        'groupId' => $request->groupId,
                        'empId' => $request->employeeId,
                    ]);
                }
            }

            if ($request->hasFile('image')) {
                $filename = $this->uploadOne($request->image, 300, 300, config('imagepath.user'));
                $this->deleteOne(config('imagepath.user'), $user->image);
                $user->update(['image' => $filename]);
            }

            if ($request->hasFile('signature')) {
                $filename = $this->uploadOne($request->signature, 400, 200, config('imagepath.signature'));
                $this->deleteOne(config('imagepath.signature'), $user->signature);
                $user->update(['signature' => $filename]);
            }

            // Phase I1 perf: one DELETE + one bulk INSERT per pivot table
            // instead of per-row delete()/save() calls.
            $now = now();

            UserHasRoles::where('userId', $userId)->delete();
            $roleRows = [];
            foreach ($roleIds as $role) {
                $roleRows[] = ['userId' => $user->id, 'roleId' => $role, 'created_at' => $now, 'updated_at' => $now];
            }
            if (!empty($roleRows)) {
                UserHasRoles::insert($roleRows);
            }

            UserManagesSectors::where('userId', $userId)->delete();
            $sectorRows = [];
            foreach ($sectorIds as $sectors) {
                $sectorRows[] = ['sectorId' => $sectors, 'userId' => $user->id, 'created_at' => $now, 'updated_at' => $now];
            }
            if (!empty($sectorRows)) {
                UserManagesSectors::insert($sectorRows);
            }

            UserManageProduct::where('userId', $userId)->delete();
            $categoryRows = [];
            foreach ($productCategoryIds as $categories) {
                $categoryRows[] = ['productCategoryId' => $categories, 'userId' => $user->id, 'created_at' => $now, 'updated_at' => $now];
            }
            if (!empty($categoryRows)) {
                UserManageProduct::insert($categoryRows);
            }

            if ($hasApprovalCapabilities) {
                app(ApprovalCapabilityService::class)->syncUserAssignments($user, $approvalCapabilities);
            }
            return response()->json(['message' => 'User updated successfully'], 200);
        } catch (\Exception $e) {
            return response()->json(['error' => 'User not found', 'error' => $e], 404);
        }
    }

    public function deleteUser($userId)
    {
        $user = User::find($userId);
        if (!$user) {
            return response()->json(['message' => 'User not found'], 404);
        }

        if ($user->isSuperAdmin === '1') {
            return response()->json(['message' => 'Cannot Delete Super Admin'], 403);
        }

        if ($user->image) {
            $this->deleteOne(config('imagepath.user'), $user->image);
          }

        $user->delete();
        $data = UserHasRoles::where('userId', $userId)->get();
        foreach ($data as $value) {
            $value->delete();
        }
        $data = UserManagesSectors::where('userId', $userId)->get();
        foreach ($data as $value) {
            $value->delete();
        }
        $data = UserManageProduct::where('userId', $userId)->get();
        foreach ($data as $value) {
            $value->delete();
        }
        return response()->json(['message' => 'User delete successfully'], 200);
    }

    public function statusUpdate(Request $request, $id)
    {
        $user = User::find($id);
        $user->status = $request->status;
        $user->update();
        return response()->json([
            'message' => 'User Status change successfully',
        ], 200);
    }


    public function getSelf()
    {
        $userId = auth()->user()->id;

        $user = User::with([
            'roles.role',
            'roles2.permissions',
            'roles2.approvalCapabilityAssignments.approvalCapability',
            'roles2.approvalCapabilityAssignments.company',
            'approvalCapabilityAssignments.approvalCapability',
            'approvalCapabilityAssignments.company',
            'sectors.sector',
            'categories.category',
        ])->where('id', $userId)->firstOrFail();

        // Extract permission names from roles
        $permissionNames = collect($user->roles2)->flatMap(function ($role) {
            return collect($role->permissions)->pluck('name');
        })->unique()->values()->all();

        $payload = (new UserResource($user))->toArray($request = request());
        $payload['permissions'] = $permissionNames;
        $payload['approvalCapabilities'] = app(ApprovalCapabilityService::class)
            ->getEffectiveAssignments($user)
            ->values()
            ->all();
        $payload['approvalCapabilitiesBypassed'] = (bool) ($user->isSuperAdmin ?? false);

        return response()->json(['message' => 'User get successfully', 'user' => $payload],  200);
    }

    private function hasApprovalCapabilitiesPayload(Request $request): bool
    {
        return $request->has('approvalCapabilities') || $request->has('approvalCapabilitiesPayload');
    }

    private function parseApprovalCapabilitiesPayload(Request $request): array
    {
        $payload = $request->input('approvalCapabilities');

        if (is_array($payload)) {
            return $payload;
        }

        $raw = $request->input('approvalCapabilitiesPayload');

        if ($raw === null || trim((string) $raw) === '') {
            return [];
        }

        $decoded = json_decode((string) $raw, true);

        if (!is_array($decoded)) {
            throw ValidationException::withMessages([
                'approvalCapabilitiesPayload' => ['Approval capabilities payload must be valid JSON.'],
            ]);
        }

        return $decoded;
    }
}
