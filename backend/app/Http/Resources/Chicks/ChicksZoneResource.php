<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ChicksZoneResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id'   => $this->id,
            'zoneName' => $this->zoneName,
            'districts' => $this->districts->map(function ($district) {
                return [
                    'id' => $district->id,
                    'name' => $district->name,
                ];
            }),
            'heads' => $this->heads->map(function ($head) {
                return [
                    'id' => $head->id,
                    'employeeId' => $head->employeeId,
                    'employeeName' => $head->employeeName,
                ];
            }),
            'members' => $this->members->map(function ($member) {
                return [
                    'id' => $member->id,
                    'employeeId' => $member->employeeId,
                    'employeeName' => $member->employeeName,
                ];
            }),
            // 'location' => $this->location,
            // 'zonalHead' => $this->zonalHead,
            // 'zonalMember' => $this->zonalMember,
            'note' => $this->note,
        ];
    }
}
