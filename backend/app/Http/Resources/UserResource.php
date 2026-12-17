<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use App\Services\ApprovalCapabilityService;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    use ExposesUserAttribution;
    /**
     * Transform the resource into an array.
     *
     * @param  \Illuminate\Http\Request  $request
     * @return array|\Illuminate\Contracts\Support\Arrayable|\JsonSerializable
     */
    public function toArray($request)
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'username' => $this->username,
            'email' => $this->email,
            'employeeId' => $this->employeeId,
            'isSuperAdmin' => $this->isSuperAdmin,
            'isAdmin' => $this->isAdmin,
            'email_verified_at' => $this->email_verified_at,
            'isBanned' => $this->isBanned,
            'defaultCompanyId' => $this->defaultCompanyId !== null ? (int) $this->defaultCompanyId : null,
            'image' => $this->image
    ? asset(trim(config('imagepath.user'), '/') . '/' . ltrim($this->image, '/'))
    : asset('images/blank-image.png'),
'signature' => $this->signature
    ? asset(trim(config('imagepath.signature'), '/') . '/' . ltrim($this->signature, '/'))
    : asset('images/blank-image.png'),
                 'ipAddress' => $this->ipAddress,
            'note' => $this->note,
            'status' => $this->status,
            'roles' => $this->roles->map(function ($role) {
                return [
                    'id' => $role->id,
                    'userId' => $this->id,
                    'roleId' => $role->roleId,
                    'roleName' => $role->role->roleName ?? 'null',
                ];
            }),
            'sectors' => $this->sectors->map(function ($sector) {
                return [
                    'id' => $sector->id,
                    'userId' => $this->id,
                    'sectorId' => $sector->sectorId,
                    'name' => $sector->sector->name ?? 'null',
                ];
            }),
            'categories' => $this->categories->map(function ($category) {
                return [
                    'id' => $category->id,
                    'userId' => $this->id,
                    'productCategoryId' => $category->productCategoryId,
                    'name' => $category->category->name ?? 'null',
                ];
            }),
            'empSalesGroup' => [
                'id' => $this->empSalesGroup->id ?? null,
                'groupName' => $this->empSalesGroup->groupName ?? null,

            ],
            'groupRole' => $this->groupRole,
            'approvalCapabilities' => ApprovalCapabilityAssignmentResource::collection(
                $this->whenLoaded('approvalCapabilityAssignments')
            ),
            'effectiveApprovalCapabilities' => app(ApprovalCapabilityService::class)
                ->getEffectiveAssignments($this->resource)
                ->values()
                ->all(),
            'updater' => $this->whenLoaded('updater', fn () => $this->attributionUser($this->updater)),

        ];
    }
}
