<?php

namespace App\Http\Requests;

use App\Models\MaterialReturnItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class InspectReturnRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'inspectionResults' => 'required|array|min:1',
            'inspectionResults.*.id' => 'required|exists:material_return_items,id',
            'inspectionResults.*.acceptedQty' => 'required|numeric|min:0',
            'inspectionResults.*.rejectedQty' => 'required|numeric|min:0',
            'inspectionResults.*.condition' => 'required|in:good,damaged,expired,needs_repair',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            foreach ($this->input('inspectionResults', []) as $result) {
                $returnItem = MaterialReturnItem::query()->find($result['id'] ?? null);

                if ($returnItem === null) {
                    continue;
                }

                $acceptedQty = (float) ($result['acceptedQty'] ?? 0);
                $rejectedQty = (float) ($result['rejectedQty'] ?? 0);
                $returnedQty = (float) $returnItem->returnedQty;

                if (abs(($acceptedQty + $rejectedQty) - $returnedQty) > 0.0001) {
                    $validator->errors()->add(
                        'inspectionResults',
                        'Accepted and rejected quantities must equal the returned quantity for each line.'
                    );
                    break;
                }
            }
        });
    }
}
