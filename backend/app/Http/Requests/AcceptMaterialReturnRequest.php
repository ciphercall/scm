<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AcceptMaterialReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'originSectorId'     => 'nullable|integer|exists:sectors,id',
            'quarantineSectorId' => 'nullable|integer|exists:sectors,id', // recheck sector
        ];
    }
}