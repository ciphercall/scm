<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QcDepartmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'code'        => $this->code,
            'name'        => $this->name,
            'nameBn'      => $this->nameBn,
            'description' => $this->description,
            'icon'        => $this->icon,
            'color'       => $this->color,
            'isActive'    => $this->isActive,

            'categories'  => $this->whenLoaded('categories', fn () =>
                $this->categories->map(fn ($c) => [
                    'id'   => $c->id,
                    'name' => $c->categoryName ?? $c->name ?? '',
                ])
            ),

            'users' => $this->whenLoaded('users', fn () =>
                $this->users->map(fn ($u) => [
                    'id'         => $u->id,
                    'name'       => $u->name ?? $u->username ?? '',
                    'canInspect' => (bool) $u->pivot->canInspect,
                    'canApprove' => (bool) $u->pivot->canApprove,
                    'canManage'  => (bool) $u->pivot->canManage,
                ])
            ),

            'inspectionCount' => $this->when(
                $this->inspections_count !== null,
                $this->inspections_count
            ),
            'parameterCount'  => $this->when(
                $this->parameters_count !== null,
                $this->parameters_count
            ),
            'usersCount'      => $this->when(
                $this->users_count !== null,
                $this->users_count
            ),
            'pendingInspections' => $this->when(
                $this->pendingInspections !== null,
                $this->pendingInspections
            ),
            'completedInspections' => $this->when(
                $this->completedInspections !== null,
                $this->completedInspections
            ),
            'passedInspections' => $this->when(
                $this->passedInspections !== null,
                $this->passedInspections
            ),
            'failedInspections' => $this->when(
                $this->failedInspections !== null,
                $this->failedInspections
            ),

            'createdBy'  => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id'       => $this->creator->id,
                'name'     => $this->creator->name ?? $this->creator->username ?? '',
                'username' => $this->creator->username,
            ] : null),
            'creator' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id'       => $this->creator->id,
                'name'     => $this->creator->name ?? $this->creator->username ?? '',
                'username' => $this->creator->username,
            ] : null),
            'updater' => $this->whenLoaded('updater', fn () => $this->updater ? [
                'id'       => $this->updater->id,
                'name'     => $this->updater->name ?? $this->updater->username ?? '',
                'username' => $this->updater->username,
            ] : null),
            'submitter' => $this->whenLoaded('submitter', fn () => $this->submitter ? [
                'id'       => $this->submitter->id,
                'name'     => $this->submitter->name ?? $this->submitter->username ?? '',
                'username' => $this->submitter->username,
            ] : null),
            'approver' => $this->whenLoaded('approver', fn () => $this->approver ? [
                'id'       => $this->approver->id,
                'name'     => $this->approver->name ?? $this->approver->username ?? '',
                'username' => $this->approver->username,
            ] : null),
            'creatorName' => $this->whenLoaded('creator', fn () => $this->creator->name ?? $this->creator->username ?? ''),
            'created_at' => $this->created_at?->toDateTimeString(),
            'updated_at' => $this->updated_at?->toDateTimeString(),
        ];
    }
}
