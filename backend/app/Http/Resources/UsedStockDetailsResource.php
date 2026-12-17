<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UsedStockDetailsResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $row = $this->resource;

        $issueType = (string) $row->issueType;
        $productId = (int) $row->productId;
        $sectorId = (int) $row->sectorId;
        $holderId = $row->holderId !== null ? (int) $row->holderId : null;
        $batchNo = $this->nullableString($row->batchNo);
        $lotNo = $this->nullableString($row->lotNo);

        $qty = (float) $row->qty;
        $totalValue = (float) $row->totalValue;
        $unitCost = $qty > 0 ? round($totalValue / $qty, 2) : 0.0;

        return [
            'id' => $this->encodeSummaryKey($productId, $sectorId, $issueType, $holderId, $batchNo, $lotNo),
            'issueType' => $issueType,
            'issueTypeLabel' => $this->issueTypeLabel($issueType),
            'productId' => $productId,
            'productName' => (string) ($row->productName ?? ''),
            'sku' => (string) ($row->sku ?? ''),
            'categoryId' => $row->categoryId ? (int) $row->categoryId : null,
            'categoryName' => $row->categoryName,
            'subcategoryId' => $row->subcategoryId ? (int) $row->subcategoryId : null,
            'subcategoryName' => $row->subcategoryName,
            'sectorId' => $sectorId,
            'sectorName' => (string) ($row->sectorName ?? '-'),
            'holderId' => $holderId,
            'holderName' => $this->holderName($issueType, $row),
            'holderCode' => null,
            'batchNo' => $batchNo,
            'lotNo' => $lotNo,
            'uom' => (string) ($row->uom ?? ''),
            'qty' => $qty,
            'availableQty' => (float) $row->availableQty,
            'assignedQty' => (float) $row->assignedQty,
            'returnedQty' => (float) $row->returnedQty,
            'unitCost' => $unitCost,
            'totalValue' => $totalValue,
            'issueCount' => (int) $row->issueCount,
            'lastIssueAt' => $this->formatDate($row->lastIssueAt),
            'status' => $this->rowStatus($issueType, $row->rawStatus ?? null),
            'stockId' => $row->stockId ? (int) $row->stockId : null,
        ];
    }

    private function encodeSummaryKey(int $productId, int $sectorId, string $issueType, ?int $holderId, ?string $batchNo, ?string $lotNo): string
    {
        $parts = [
            $productId,
            $sectorId,
            $issueType,
            $holderId ?? '',
            $batchNo ?? '',
            $lotNo ?? '',
        ];

        return implode(':', $parts);
    }

    private function issueTypeLabel(string $issueType): string
    {
        return match ($issueType) {
            'sector' => 'Sector Wise',
            'department' => 'Department Wise',
            'employee' => 'Employee Wise',
            'vehicle' => 'Vehicle Wise',
            'project' => 'Project Wise',
            'flock' => 'Flock Wise',
            default => ucfirst($issueType).' Wise',
        };
    }

    private function holderName(string $issueType, object $row): ?string
    {
        if ($issueType === 'sector') {
            return (string) ($row->sectorName ?? '-');
        }

        return $row->holderName ?? null;
    }

    private function rowStatus(string $issueType, ?string $rawStatus): string
    {
        if ($issueType === 'sector') {
            return 'available';
        }

        return $rawStatus === 'active' ? 'assigned' : ($rawStatus ?? 'assigned');
    }

    private function nullableString(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (string) $value;
    }

    private function formatDate(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        try {
            return \Illuminate\Support\Carbon::parse($value)->format('Y-m-d');
        } catch (\Throwable) {
            return null;
        }
    }
}
