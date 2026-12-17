<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class JournalEntryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

   public function rules(): array
{
    return [
        'entries' => 'required|array',
        'entries.*.voucherNo' => 'required|string|max:255',
        'entries.*.voucherDate' => 'required|date',
        'entries.*.companyId' => 'required|integer|exists:companies,id',

        'entries.*.debitSubGroupId' => 'required|integer|exists:account_sub_groups,id',
        'entries.*.debitHeadId' => 'required|integer|exists:account_ledger_name,id',
        'entries.*.debit' => 'required|numeric|gt:0',

        'entries.*.creditSubGroupId' => 'required|integer|exists:account_sub_groups,id',
        'entries.*.creditHeadId' => 'required|integer|exists:account_ledger_name,id',
        'entries.*.credit' => 'required|numeric|gt:0',

        'entries.*.checkNo' => 'nullable|string|max:255',
        'entries.*.checkDate' => 'nullable|date',
        'entries.*.trxId' => 'nullable|string|max:255',
        'entries.*.ref' => 'nullable|string|max:255',
        'entries.*.note' => 'nullable|string|max:1000',
    ];
}

public function withValidator($validator)
{
    $validator->after(function ($validator) {
        foreach ($this->input('entries', []) as $index => $entry) {
            if (($entry['debit'] ?? 0) != ($entry['credit'] ?? 0)) {
                $validator->errors()->add(
                    "entries.$index.debit",
                    "Debit and credit must be equal."
                );
            }
        }
    });
}
}