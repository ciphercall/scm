<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DocumentPrintRecordResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $printedAt = $this->formatPrintedAt($this->read('printedAt'));

        return [
            'id' => $this->read('id'),
            'documentType' => $this->read('documentType', ''),
            'documentLabel' => $this->read('documentLabel', ''),
            'documentId' => $this->read('documentId'),
            'documentNumber' => $this->read('documentNumber', ''),
            'companyId' => $this->read('companyId'),
            'verificationCode' => $this->read('verificationCode', ''),
            'barcodeValue' => $this->read('barcodeValue', ''),
            'barcodeFormat' => $this->read('barcodeFormat', 'code128'),
            'printedAt' => $printedAt,
            'printedById' => $this->read('printedById'),
            'printedByName' => $this->read('printedByName') ?? data_get($this->resource, 'printedBy.name'),
            'snapshot' => $this->read('snapshot', []),
            'meta' => $this->read('meta', []),
        ];
    }

    private function read(string $key, mixed $default = null): mixed
    {
        return data_get($this->resource, $key, $default);
    }

    private function formatPrintedAt(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        if ($value instanceof \DateTimeInterface) {
            return $value->format(DATE_ATOM);
        }

        try {
            return \Illuminate\Support\Carbon::parse($value)->toIso8601String();
        } catch (\Throwable) {
            return (string) $value;
        }
    }
}