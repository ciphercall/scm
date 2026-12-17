<?php

namespace App\Services;

use App\Models\QcInspection;
use App\Models\QcInspectionDetail;
use App\Models\QcStandard;
use App\Models\QcStandardDetail;
use App\Models\QcWarningLog;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class QcStandardService
{
    public function findApplicableStandard(QcInspection $inspection): ?QcStandard
    {
        $inspection->loadMissing(['product.category', 'grn']);

        return QcStandard::query()
            ->with('details')
            ->where('companyId', $inspection->companyId)
            ->where('isActive', true)
            ->where(function ($query) use ($inspection) {
                $query->where('productId', $inspection->productId)
                    ->orWhereNull('productId');
            })
            ->where(function ($query) use ($inspection) {
                $query->where('categoryId', $inspection->product?->categoryId)
                    ->orWhereNull('categoryId');
            })
            ->where(function ($query) use ($inspection) {
                $query->where('vendorId', $inspection->grn?->vendorId)
                    ->orWhereNull('vendorId');
            })
            ->get()
            ->sortByDesc(fn (QcStandard $standard) => $this->specificityScore($standard, $inspection))
            ->first();
    }

    public function syncWarningsForInspection(QcInspection $inspection): Collection
    {
        $standard = $this->findApplicableStandard($inspection);

        if (!$standard) {
            return collect();
        }

        $inspection->loadMissing('details');
        $rules = $standard->details->keyBy('parameterId');

        return DB::transaction(function () use ($inspection, $standard, $rules) {
            $warnings = collect();

            foreach ($inspection->details as $detail) {
                $rule = $rules->get($detail->parameterId);

                if (!$rule) {
                    continue;
                }

                $comparison = $this->compareValueWithStandard($detail->actualValue, $rule);

                if ($comparison === null) {
                    $this->autoClearWarnings($inspection, $detail);
                    continue;
                }

                $warnings->push(
                    QcWarningLog::query()->updateOrCreate(
                        [
                            'inspectionId' => $inspection->id,
                            'inspectionDetailId' => $detail->id,
                            'resolutionStatus' => 'open',
                        ],
                        [
                            'standardId' => $standard->id,
                            'standardDetailId' => $rule->id,
                            'parameterId' => $rule->parameterId,
                            'actualValue' => $detail->actualValue,
                            'expectedRange' => $comparison['expectedRange'],
                            'warningType' => $comparison['warningType'],
                            'warningMessage' => $comparison['message'],
                        ]
                    )
                );
            }

            return $warnings;
        });
    }

    public function compareValueWithStandard(mixed $actualValue, QcStandardDetail $rule): ?array
    {
        if ($actualValue === null || $actualValue === '') {
            if (!$rule->isMandatory) {
                return null;
            }

            return [
                'warningType' => 'missing_value',
                'expectedRange' => $this->expectedRange($rule),
                'message' => "Mandatory QC parameter {$rule->parameterName} is missing.",
            ];
        }

        if (!is_numeric($actualValue)) {
            return null;
        }

        $actual = (float) $actualValue;
        $min = is_numeric($rule->minValue) ? (float) $rule->minValue : null;
        $max = is_numeric($rule->maxValue) ? (float) $rule->maxValue : null;
        $target = is_numeric($rule->targetValue) ? (float) $rule->targetValue : null;
        $tolerance = is_numeric($rule->toleranceValue) ? (float) $rule->toleranceValue : null;

        if ($min !== null && $actual < $min) {
            return [
                'warningType' => 'below_minimum',
                'expectedRange' => $this->expectedRange($rule),
                'message' => "QC value {$actualValue} is below minimum {$rule->minValue} for {$rule->parameterName}.",
            ];
        }

        if ($max !== null && $actual > $max) {
            return [
                'warningType' => 'above_maximum',
                'expectedRange' => $this->expectedRange($rule),
                'message' => "QC value {$actualValue} is above maximum {$rule->maxValue} for {$rule->parameterName}.",
            ];
        }

        if ($target !== null && $tolerance !== null) {
            $lower = $target - $tolerance;
            $upper = $target + $tolerance;

            if ($actual < $lower || $actual > $upper) {
                return [
                    'warningType' => 'outside_tolerance',
                    'expectedRange' => $this->expectedRange($rule),
                    'message' => "QC value {$actualValue} is outside the tolerance window for {$rule->parameterName}.",
                ];
            }
        }

        return null;
    }

    public function resolveWarning(QcWarningLog $warning, array $data, int $userId): QcWarningLog
    {
        $warning->update([
            'resolutionStatus' => $data['resolutionStatus'],
            'resolutionNote' => $data['resolutionNote'] ?? null,
            'resolvedBy' => $userId,
            'resolvedAt' => now(),
        ]);

        return $warning->fresh(['inspectionDetail', 'standardDetail', 'resolver']);
    }

    public function ensureInspectionCanComplete(QcInspection $inspection, string $result, bool $overrideWarnings = false, ?string $resolutionNote = null, ?int $userId = null): void
    {
        $inspection->loadMissing('warningLogs.standardDetail');

        $blockingWarnings = $inspection->warningLogs
            ->filter(function (QcWarningLog $warning) use ($result) {
                if (!($warning->standardDetail?->isMandatory ?? true)) {
                    return false;
                }

                $status = $warning->resolutionStatus ?? 'open';

                if (in_array($status, ['accepted_with_note', 'overridden', 'auto_cleared'], true)) {
                    return false;
                }

                if ($status === 'rejected') {
                    return $result === 'passed';
                }

                return in_array($status, ['open', 'escalated'], true);
            })
            ->values();

        if ($blockingWarnings->isEmpty()) {
            return;
        }

        if (!$overrideWarnings || !$resolutionNote) {
            throw ValidationException::withMessages([
                'warnings' => 'Mandatory QC warnings must be resolved, rejected into failure handling, or explicitly overridden before completion.',
            ]);
        }

        foreach ($blockingWarnings as $warning) {
            $this->resolveWarning($warning, [
                'resolutionStatus' => 'overridden',
                'resolutionNote' => $resolutionNote,
            ], (int) $userId);
        }
    }

    private function specificityScore(QcStandard $standard, QcInspection $inspection): int
    {
        $score = 0;

        if ((int) $standard->productId === (int) $inspection->productId) {
            $score += 100;
        }

        if ((int) $standard->categoryId === (int) $inspection->product?->categoryId) {
            $score += 30;
        }

        if ((int) $standard->vendorId === (int) $inspection->grn?->vendorId) {
            $score += 20;
        }

        return $score;
    }

    private function expectedRange(QcStandardDetail $rule): string
    {
        if ($rule->targetValue !== null && $rule->toleranceValue !== null) {
            return $rule->targetValue . ' +/- ' . $rule->toleranceValue;
        }

        if ($rule->minValue !== null || $rule->maxValue !== null) {
            return ($rule->minValue ?? '-inf') . ' to ' . ($rule->maxValue ?? '+inf');
        }

        return (string) ($rule->targetValue ?? 'defined by QC standard');
    }

    private function autoClearWarnings(QcInspection $inspection, QcInspectionDetail $detail): void
    {
        QcWarningLog::query()
            ->where('inspectionId', $inspection->id)
            ->where('inspectionDetailId', $detail->id)
            ->where('resolutionStatus', 'open')
            ->update([
                'resolutionStatus' => 'auto_cleared',
                'resolutionNote' => 'Automatically cleared after compliant QC re-entry.',
                'resolvedAt' => now(),
            ]);
    }
}