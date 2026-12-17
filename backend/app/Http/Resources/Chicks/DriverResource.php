<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DriverResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'phone' => $this->phone,
            'isOurEmployee' => $this->isOurEmployee,
            'employeeId' => $this->employeeId,
            'licenseNo' => $this->licenseNo,
            'licenseIssueDate' => $this->licenseIssueDate,
            'licenseExpiryDate' => $this->licenseExpiryDate,
            'address' => $this->address,
            'bloodGroup' => $this->bloodGroup,
            'remarks' => $this->remarks,
            'status' => $this->status,
        ];
    }
}