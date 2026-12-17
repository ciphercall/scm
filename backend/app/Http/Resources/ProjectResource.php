<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProjectResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $company = $this->relationLoaded('company') ? $this->company : null;
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
        $manager = $this->relationLoaded('manager') ? $this->manager : null;
        $creator = $this->relationLoaded('creator') ? $this->creator : null;
        $managerName = $manager ? trim(($manager->first_name ?? '') . ' ' . ($manager->last_name ?? '')) : null;

        return [
            'id' => $this->id,
            'projectCode' => $this->projectCode,
            'projectName' => $this->projectName,
            'projectNameBn' => $this->projectNameBn,
            'companyId' => $this->companyId,
            'sectorId' => $this->sectorId,
            'managerId' => $this->managerId,
            'company' => $company ? [
                'id' => $company->id,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
            ] : null,
            'sector' => $sector ? [
                'id' => $sector->id,
                'name' => $sector->name,
                'companyId' => $sector->companyId,
            ] : null,
            'startDate' => $this->startDate,
            'endDate' => $this->endDate,
            'budget' => $this->budget,
            'spent' => $this->spent,
            'progress' => (float) $this->budget > 0 ? round(((float) $this->spent / (float) $this->budget) * 100, 2) : 0,
            'description' => $this->description,
            'status' => $this->status,
            'manager' => $manager ? [
                'id' => $manager->id,
                'emp_id' => $manager->emp_id,
                'name' => $managerName ?: $manager->emp_id,
                'employeeName' => $managerName ?: $manager->emp_id,
                'email' => $manager->email,
            ] : null,
            'createdById' => $this->createdBy,
            'createdBy' => $creator ? $creator->name : null,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
