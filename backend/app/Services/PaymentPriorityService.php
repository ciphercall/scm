<?php

namespace App\Services;

use App\Models\InvoicePaymentPriority;
use App\Models\SupplierInvoice;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class PaymentPriorityService
{
    public function setManualPriority(SupplierInvoice $invoice, array $data, ?int $userId = null): InvoicePaymentPriority
    {
        $this->assertQueueEligible($invoice);

        return DB::transaction(function () use ($invoice, $data, $userId) {
            return InvoicePaymentPriority::updateOrCreate(
                ['invoiceId' => $invoice->id],
                [
                    'scheduleId' => $invoice->payableSchedule?->id,
                    'companyId' => $invoice->companyId,
                    'vendorId' => $invoice->vendorId,
                    'manualPriority' => $data['manualPriority'],
                    'isPinned' => (bool) ($data['isPinned'] ?? false),
                    'prioritySource' => 'manual',
                    'reason' => $data['reason'] ?? null,
                    'effectiveFrom' => $data['effectiveFrom'] ?? now()->toDateString(),
                    'effectiveTo' => $data['effectiveTo'] ?? null,
                    'isActive' => true,
                    'setBy' => $userId,
                    'setAt' => now(),
                ]
            );
        });
    }

    public function clearManualPriority(SupplierInvoice $invoice, ?int $userId = null): ?InvoicePaymentPriority
    {
        $priority = InvoicePaymentPriority::query()->where('invoiceId', $invoice->id)->first();

        if (!$priority) {
            return null;
        }

        $priority->update([
            'manualPriority' => null,
            'isPinned' => false,
            'prioritySource' => 'auto',
            'reason' => null,
            'setBy' => $userId,
            'setAt' => now(),
            'effectiveFrom' => null,
            'effectiveTo' => null,
            'isActive' => false,
        ]);

        return $priority->fresh();
    }

    public function buildQueue(int $companyId, ?int $vendorId = null): Collection
    {
        $rows = $this->baseQueueQuery($companyId, $vendorId)
            ->get()
            ->values();

        $invoiceIds = $rows->pluck('invoiceId')->filter()->unique()->all();
        $invoicesById = empty($invoiceIds)
            ? collect()
            : SupplierInvoice::query()
                ->with([
                    'creator:id,name,username',
                    'updater:id,name,username',
                    'submitter:id,name,username',
                    'approver:id,name,username',
                    'verifiedByUser:id,name,username',
                ])
                ->whereIn('id', $invoiceIds)
                ->get()
                ->keyBy('id');

        return $rows->map(function ($row, int $index) use ($invoicesById) {
                $priorityApplies = (bool) $row->priorityApplies;
                $isManual = (bool) $row->manualPriorityApplies;
                $isPinned = $priorityApplies ? (bool) $row->isPinned : false;
                $manualPriority = $priorityApplies && $row->manualPriority !== null
                    ? (int) $row->manualPriority
                    : null;
                $baseType = $row->baseType ?: 'invoice_date';
                $ruleCode = $row->ruleCode ?: null;
                $termDays = (int) ($row->termDays ?? 0);
                $extraDays = (int) ($row->extraDays ?? 0);
                $totalTermDays = $termDays + $extraDays;
                $baseDate = $this->formatDate($row->baseDate ?? null);
                $approvalContext = $isManual
                    ? trim('Manual override' . ($row->priorityReason ? ': ' . $row->priorityReason : ''))
                    : ($row->approvedAt ? 'Approved on ' . Carbon::parse($row->approvedAt)->format('Y-m-d') : 'Awaiting approval context');
                $dueDateRule = trim(sprintf(
                    '%s %s + %d day%s%s',
                    ucwords(str_replace('_', ' ', $baseType)),
                    $baseDate ?: 'n/a',
                    $totalTermDays,
                    $totalTermDays === 1 ? '' : 's',
                    $ruleCode ? ' via ' . $ruleCode : ''
                ));

                $invoice = $invoicesById->get((int) $row->invoiceId);

                return [
                    'invoiceId' => (int) $row->invoiceId,
                    'invoiceNo' => $row->invoiceNo,
                    'status' => $row->status,
                    'vendor' => [
                        'id' => $row->vendorId !== null ? (int) $row->vendorId : null,
                        'name' => $row->vendorName,
                    ],
                    'amounts' => [
                        'grandTotal' => (float) $row->grandTotal,
                        'paidAmount' => (float) $row->paidAmount,
                        'balanceAmount' => (float) $row->balanceAmount,
                    ],
                    'dates' => [
                        'invoiceDate' => $this->formatDate($row->invoiceDate ?? null),
                        'dueDate' => $this->formatDate($row->queueDueDate ?? null),
                        'approvedAt' => $this->formatDateTime($row->approvedAt ?? null),
                    ],
                    'queue' => [
                        'systemPriority' => $index + 1,
                        'isManual' => $isManual,
                        'isPinned' => $isPinned,
                        'manualPriority' => $manualPriority,
                        'prioritySource' => $priorityApplies && ($manualPriority !== null || $isPinned)
                            ? ($row->prioritySource ?: 'manual')
                            : 'auto',
                        'isOverdue' => (bool) $row->isOverdue,
                        'reason' => $priorityApplies ? $row->priorityReason : null,
                    ],
                    'schedule' => [
                        'id' => $row->scheduleId !== null ? (int) $row->scheduleId : null,
                        'baseDate' => $baseDate,
                        'calculatedDueDate' => $this->formatDate($row->calculatedDueDate ?? null),
                        'plannedPaymentDate' => $this->formatDate($row->plannedPaymentDate ?? null),
                        'termDays' => $termDays,
                        'extraDays' => $extraDays,
                        'status' => $row->scheduleStatus,
                        'ruleCode' => $ruleCode,
                        'baseType' => $baseType,
                    ],
                    'explanation' => [
                        'dueDateRule' => $dueDateRule,
                        'approvalContext' => $approvalContext,
                        'productType' => 'Supplier invoice',
                    ],
                    'creator' => $this->userSnippet($invoice?->creator),
                    'updater' => $this->userSnippet($invoice?->updater),
                    'submitter' => $this->userSnippet($invoice?->submitter),
                    'approver' => $this->userSnippet($invoice?->approver ?? $invoice?->verifiedByUser),
                ];
            });
    }

    private function userSnippet($user): ?array
    {
        if (!$user) {
            return null;
        }

        return [
            'id' => (int) $user->id,
            'name' => $user->name,
            'username' => $user->username,
        ];
    }

    private function baseQueueQuery(int $companyId, ?int $vendorId = null)
    {
        return DB::table('view_scm_payable_queue_snapshot')
            ->where('companyId', $companyId)
            ->when($vendorId !== null, fn ($query) => $query->where('vendorId', $vendorId))
            ->orderByRaw('CASE WHEN "priorityApplies" AND ("manualPriority" IS NOT NULL OR "isPinned") THEN 0 ELSE 1 END')
            ->orderByRaw('CASE WHEN "priorityApplies" AND "isPinned" THEN 0 ELSE 1 END')
            ->orderByRaw('CASE WHEN "priorityApplies" AND "manualPriority" IS NOT NULL THEN "manualPriority" ELSE 2147483647 END')
            ->orderByRaw('CASE WHEN "isOverdue" THEN 0 ELSE 1 END')
            ->orderBy('queueDueDate')
            ->orderByRaw('"approvedAt" ASC NULLS LAST')
            ->orderByRaw('"invoiceCreatedAt" ASC NULLS LAST')
            ->orderBy('invoiceId');
    }

    private function formatDate($value): ?string
    {
        return $value ? Carbon::parse($value)->format('Y-m-d') : null;
    }

    private function formatDateTime($value): ?string
    {
        return $value ? Carbon::parse($value)->format('Y-m-d H:i:s') : null;
    }

    private function assertQueueEligible(SupplierInvoice $invoice): void
    {
        if (!in_array($invoice->status, ['approved', 'scheduled_for_payment', 'partially_paid'], true)) {
            throw new InvalidArgumentException('Invoice is not eligible for the payment queue.');
        }

        if ((float) $invoice->balanceAmount <= 0) {
            throw new InvalidArgumentException('Only unpaid invoices can receive payment priority.');
        }

        if (!$invoice->payableSchedule) {
            throw new InvalidArgumentException('Invoice must have a payable schedule before setting payment priority.');
        }
    }
}