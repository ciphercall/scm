<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PermissionResource;
use App\Http\Resources\RolePermissionResource;
use App\Http\Resources\RoleResource;
use App\Models\Permission;
use App\Models\Role;
use App\Models\RoleHasPermissions;
use App\Models\UserHasRoles;
use App\Services\ApprovalCapabilityService;
use Illuminate\Http\Request;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class RoleController extends Controller
{

    public function index()
    {
        $roles = Role::query()
            ->with(['permissions', 'approvalCapabilityAssignments.approvalCapability', 'approvalCapabilityAssignments.company'])
            ->orderBy('roleName')
            ->get();

        $formattedData = $roles->map(fn (Role $role) => $this->formatRole($role))->values();

        return response()->json([
            'message' => 'Role and Permission data retrieved successfully!',
            'data' => $formattedData
        ], 200);
    }


    public function storeRole(Request $request){
        $validated = $request->validate([
            'roleName' => ['required', 'string', 'max:255', Rule::unique('roles', 'roleName')],
            'permission' => ['required', 'array', 'min:1'],
            'permission.*' => ['integer', 'distinct', 'exists:permissions,id'],
            'approvalCapabilitiesPayload' => ['sometimes', 'nullable', 'string'],
        ]);

        $hasApprovalCapabilities = $this->hasApprovalCapabilitiesPayload($request);
        $approvalCapabilities = $hasApprovalCapabilities
            ? $this->parseApprovalCapabilitiesPayload($request)
            : [];

        $data = new Role();
        $data->roleName = trim($validated['roleName']);
        $data->save();
        $data->permissions()->sync($validated['permission']);

        if ($hasApprovalCapabilities) {
            app(ApprovalCapabilityService::class)->syncRoleAssignments($data, $approvalCapabilities);
        }

        $data->load(['permissions', 'approvalCapabilityAssignments.approvalCapability', 'approvalCapabilityAssignments.company']);

        return response()->json([
            'message' => 'Role Created Successfully!',
            'data' =>new RoleResource($data)
        ], 200);
    }

    public function search_by_role($id){
        $role = Role::query()
            ->with(['permissions', 'approvalCapabilityAssignments.approvalCapability', 'approvalCapabilityAssignments.company'])
            ->findOrFail($id);

        $formattedData = [$this->formatRole($role)];

        return response()->json([
            'message' => 'Role and Permission data retrieved successfully!',
            'data' => $formattedData
        ], 200);
    }

    public function update_role_By_RoleId(Request $request, $id)
    {
        $role = Role::findOrFail($id);

        $validated = $request->validate([
            'roleName' => ['sometimes', 'required', 'string', 'max:255', Rule::unique('roles', 'roleName')->ignore($role->id)],
            'permission' => ['sometimes', 'array', 'min:1'],
            'permission.*' => ['integer', 'distinct', 'exists:permissions,id'],
            'approvalCapabilitiesPayload' => ['sometimes', 'nullable', 'string'],
        ]);

        $hasApprovalCapabilities = $this->hasApprovalCapabilitiesPayload($request);
        $approvalCapabilities = $hasApprovalCapabilities
            ? $this->parseApprovalCapabilitiesPayload($request)
            : [];

        if (array_key_exists('roleName', $validated)) {
            $role->roleName = trim($validated['roleName']);
            $role->save();
        }
        if (array_key_exists('permission', $validated)) {
            $role->permissions()->sync($validated['permission']);
        }
        if ($hasApprovalCapabilities) {
            app(ApprovalCapabilityService::class)->syncRoleAssignments($role, $approvalCapabilities);
        }

        $role->load(['permissions', 'approvalCapabilityAssignments.approvalCapability', 'approvalCapabilityAssignments.company']);

        return response()->json([
            'message' => 'Role Updated Successfully!',
            'data' => new RoleResource($role)
        ], 200);
    }

    public function delete_role_By_RoleId($id){
        $data = Role::findOrFail($id);
        $data->delete();
        $rolePermission = RoleHasPermissions::where('roleId',$id)->get();
        foreach($rolePermission as $value){
            $value->delete();
        }
        return response()->json([
            'message' => 'Role With permission Delete Successfully!',
        ], 200);

    }
    //end
//permission section start

    public function permission()
    {
        $permissions = Permission::query()->orderBy('name')->get();
        if($permissions->isEmpty()){
            return response()->json(['message' => 'No Permission found'], 200);
        }
        return PermissionResource::collection($permissions);
    }

    public function store(Request $request)
    {
        return response()->json([
            'message' => 'Permissions are seeded from the backend catalog and cannot be created manually. Assign existing permissions to roles instead.',
        ], 405);
    }

    public function updatePermission(Request $request, $id){
        return response()->json([
            'message' => 'Permissions are seeded from the backend catalog and cannot be edited manually. Update the catalog and re-run PermissionSeeder instead.',
        ], 405);
    }

    public function deletePermission($id){
        return response()->json([
            'message' => 'Permissions are seeded from the backend catalog and cannot be deleted manually. Update the catalog and re-run PermissionSeeder instead.',
        ], 405);
    }

//    permission section end


//Admin User Add

    public function edit($id)
    {
        try {
            $role = Role::findById($id);
            $permissions = Permission::where('guard_name', 'web')->get();
            return response()->json([
                'role' => $role,
                'permissions' => $permissions
            ]);
        } catch (DecryptException $e) {
            abort(404);
        }
    }

    public function update(Request $request, $id)
    {
        try {
            $request->validate([
                'name' => ['required', 'string', 'max:24', 'min:2',
                    Rule::unique('roles')->ignore($id)->where('guard_name', 'web')
                ],
                'permissions' => 'required|array',
            ]);

            $role = Role::findById($id);
            $permissions = $request->input('permissions');
            if (!empty($permissions)) {
                $role->syncPermissions($permissions);
                $role->name = $request->name;
                $role->update();
                return response()->json(['message' => 'Role Update successfully'], 200);
            }
        } catch (DecryptException $e) {
            abort(404);
        }
    }

    public function getRolePermission(){

        $rolePermission = RoleHasPermissions::all();
        if($rolePermission->isEmpty()){
            return response()->json(['message' => 'No Data found'], 200);
        }
        return RolePermissionResource::collection($rolePermission);
    }

    public function storeRolePermission(Request $request){
        $roleId = $request->roleId;
        $permissionIds = $request->permissionId;

        // Phase I1 perf: bulk insert pivot rows in one query.
        $now = now();
        $rows = [];
        foreach ($permissionIds as $permissionId) {
            $rows[] = [
                'roleId' => $roleId,
                'permissionId' => $permissionId,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        if (!empty($rows)) {
            RoleHasPermissions::insert($rows);
        }
        return response()->json(['message' => 'Roles with permissions inserted successfully']);
    }

    public function updateRolePermission(Request $request){
        $roleId = $request->roleId;
        $permissionIds = $request->permissionId;
        $data = RoleHasPermissions::where('roleId', $roleId)->get();
        if($data->isEmpty()){
            return response()->json(['message' => 'No Data found'], 200);
        }
        // Phase I1 perf: one DELETE + one bulk INSERT instead of N+M per-row queries.
        RoleHasPermissions::where('roleId', $roleId)->delete();
        $now = now();
        $rows = [];
        foreach ($permissionIds as $permissionId) {
            $rows[] = [
                'roleId' => $roleId,
                'permissionId' => $permissionId,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        if (!empty($rows)) {
            RoleHasPermissions::insert($rows);
        }
        return response()->json([
            'message' => 'Roles with permissions updated successfully',
        ], 200);
    }

    public function getPermissionByRole(Request $request){
        $roleId = $request->roleId;
        $getData = RoleHasPermissions::where('roleId', $roleId)->get();
        if($getData->isEmpty()){
            return response()->json(['message' => 'No Data found'], 200);
        }
        return response()->json([
            'message' => 'Data Get Successfully',
            'data' => RolePermissionResource::collection($getData),
        ], 200);
    }

    private function formatRole(Role $role): array
    {
        return [
            'roleId' => $role->id,
            'roleName' => $role->roleName,
            'permissions' => $role->permissions->map(function (Permission $permission) {
                return [
                    'permissionId' => $permission->id,
                    'permissionName' => $permission->name,
                ];
            })->values(),
            'approvalCapabilities' => $role->approvalCapabilityAssignments->map(function ($assignment) {
                $definition = $assignment->approvalCapability;

                return [
                    'id' => $assignment->id,
                    'approvalCapabilityId' => $assignment->approvalCapabilityId,
                    'key' => $definition?->key,
                    'label' => $definition?->label,
                    'description' => $definition?->description,
                    'parentPermission' => $definition?->parentPermission,
                    'valueType' => $definition?->valueType,
                    'aggregationStrategy' => $definition?->aggregationStrategy,
                    'scopeType' => $definition?->scopeType,
                    'options' => $definition?->options ?? [],
                    'companyId' => $assignment->companyId,
                    'companyName' => $assignment->company?->nameEn,
                    'value' => $definition?->valueType === 'decimal'
                        ? (float) $assignment->value
                        : ($definition?->valueType === 'integer' ? (int) $assignment->value : $assignment->value),
                ];
            })->values(),
        ];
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

    public function userHasRole(Request $request){
        $userId = $request->userId;
        $roleIds = $request->roleId;
        // Phase I1 perf: bulk insert role assignments.
        $now = now();
        $rows = [];
        foreach ($roleIds as $roleId){
            $rows[] = [
                'userId' => $userId,
                'roleId' => $roleId,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        if (!empty($rows)) {
            UserHasRoles::insert($rows);
        }
        return response()->json([
            'message' => 'Assign Role successfully!',
        ], 200);

    }

    public function updateUserHasRole(Request $request){
        $userId = $request->userId;
        $roleIds = $request->roleId;
        $data = UserHasRoles::where('userId', $userId)->get();
        if($data->isEmpty()){
            return response()->json(['message' => 'No Data found'], 200);
        }
        // Phase I1 perf: one DELETE + one bulk INSERT instead of N+M per-row queries.
        UserHasRoles::where('userId', $userId)->delete();
        $now = now();
        $rows = [];
        foreach ($roleIds as $roleId){
            $rows[] = [
                'userId' => $userId,
                'roleId' => $roleId,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        if (!empty($rows)) {
            UserHasRoles::insert($rows);
        }
        return response()->json([
            'message' => 'Assign Role successfully!',
        ], 200);


    }


}
