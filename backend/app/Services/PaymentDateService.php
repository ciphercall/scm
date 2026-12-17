<?php

namespace App\Services;

use Carbon\Carbon;
use App\Models\PayableSchedule;
use App\Models\PaymentDateRule;
use App\Models\SupplierInvoice;

class PaymentDateService
{

    /**
     * Find the best rule based on priority and scope
     */
    public function findApplicableRule(SupplierInvoice $invoice): ?PaymentDateRule
    {
        return PaymentDateRule::where('companyId', $invoice->companyId)
            ->where('isActive', true)
            ->where(function ($q) use ($invoice) {

                $q->where('vendorId', $invoice->vendorId)
                    ->orWhereNull('vendorId');

            })
            ->orderBy('priorityOrder')
            ->first();
    }

    /**
     * Resolve base date depending on rule
     */
    public function resolveBaseDate(SupplierInvoice $invoice, PaymentDateRule $rule): Carbon
    {

        switch ($rule->baseDateType) {

            case 'invoice_date':
                return Carbon::parse($invoice->invoiceDate);

            case 'approval_date':
                return Carbon::parse($invoice->approvedAt ?? $invoice->created_at);

            case 'grn_date':

            default:
                if ($invoice->grn) {
                    return Carbon::parse($invoice->grn->grnDate);
                }

                return Carbon::parse($invoice->invoiceDate);
        }
    }

    /**
     * Calculate final due date
     */
    public function calculateDueDate(SupplierInvoice $invoice): Carbon
    {

        $rule = $this->findApplicableRule($invoice);

        if (!$rule) {
            return Carbon::parse($invoice->dueDate ?? $invoice->invoiceDate);
        }

        $baseDate = $this->resolveBaseDate($invoice, $rule);

        $dueDate = $baseDate
            ->copy()
            ->addDays($rule->termDays + $rule->extraDays);

        if ($rule->skipWeekends || $rule->skipHolidays) {
            $dueDate = $this->moveToWorkingDay($dueDate);
        }

        return $dueDate;
    }

    /**
     * Move date to next working day
     */
    public function moveToWorkingDay(Carbon $date): Carbon
    {

        while ($date->isWeekend()) {
            $date->addDay();
        }

        return $date;
    }

    /**
     * Create or update payable schedule
     */
    public function createOrUpdateSchedule(SupplierInvoice $invoice): PayableSchedule
    {

        $rule = $this->findApplicableRule($invoice);

        $baseDate = $rule
            ? $this->resolveBaseDate($invoice, $rule)
            : Carbon::parse($invoice->invoiceDate);

        $dueDate = $this->calculateDueDate($invoice);

        $schedule = PayableSchedule::updateOrCreate(
            ['invoiceId' => $invoice->id],
            [
                'companyId' => $invoice->companyId,
                'vendorId' => $invoice->vendorId,
                'grnId' => $invoice->grnId ?? null,
                'ruleId' => $rule?->id,

                'baseDate' => $baseDate,
                'calculatedDueDate' => $dueDate,

                'termDays' => $rule?->termDays ?? 0,
                'extraDays' => $rule?->extraDays ?? 0,

                'status' => 'calculated',

                'calculatedBy' => auth()->id(),
                'calculatedAt' => now(),

                'calculationMeta' => [
                    'ruleCode' => $rule?->ruleCode ?? null,
                    'baseType' => $rule?->baseDateType ?? 'invoice_date'
                ]
            ]
        );

        return $schedule;
    }
}