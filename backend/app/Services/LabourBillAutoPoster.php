<?php

namespace App\Services;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class LabourBillAutoPoster
{
    public function __construct(
        private readonly PublicLabourBillAccountService $labourBillService
    ) {
    }

    /**
     * Post labour bill immediately and RETURN the result.
     *
     * Use this after the main SCM transaction has committed.
     */
    public function postNow(
        string $transactionType,
        Model $document,
        ?float $qty = null
    ): array {

        try {

            /*
            |--------------------------------------------------------------------------
            | Integration enabled?
            |--------------------------------------------------------------------------
            */
            if (!config('services.sales.enabled', true)) {

                $result = [
                    'success' => false,
                    'posted' => false,
                    'skipped' => true,
                    'reason' => 'integration_disabled',
                    'message' =>
                        'Labour bill was not posted because Accounts integration is disabled.',
                ];

                Log::warning('LABOUR_BILL_SKIPPED', [
                    'transactionType' => $transactionType,
                    'documentId' => $document->getKey(),
                    'result' => $result,
                ]);

                return $result;
            }


            /*
            |--------------------------------------------------------------------------
            | Labour amount
            |--------------------------------------------------------------------------
            */

            $labourAmount = $this->labourBillService
                ->labourAmountFor(
                    $transactionType,
                    $document
                );

            if ($labourAmount <= 0) {

                return [
                    'success' => false,
                    'posted' => false,
                    'skipped' => true,
                    'reason' => 'labour_amount_zero',
                    'message' =>
                        'Labour bill was not posted because labour amount is zero.',
                    'labourAmount' => $labourAmount,
                ];
            }


            /*
            |--------------------------------------------------------------------------
            | Labour ID
            |--------------------------------------------------------------------------
            */

            $labourId = $this->labourBillService
                ->labourIdFor(
                    $transactionType,
                    $document
                );

            if ($labourId <= 0) {

                return [
                    'success' => false,
                    'posted' => false,
                    'skipped' => true,
                    'reason' => 'labour_id_missing',
                    'message' =>
                        'Labour bill was not posted because labourId is missing.',
                    'labourId' => $labourId,
                ];
            }


            /*
            |--------------------------------------------------------------------------
            | Parent GRN check
            |--------------------------------------------------------------------------
            */

            if (
                $transactionType === 'GRN'
                && $document->chunks()->exists()
            ) {

                return [
                    'success' => false,
                    'posted' => false,
                    'skipped' => true,
                    'reason' => 'parent_grn',
                    'message' =>
                        'Parent GRN labour bill was skipped because chunk GRNs are posted separately.',
                ];
            }


            /*
            |--------------------------------------------------------------------------
            | Transaction number
            |--------------------------------------------------------------------------
            */

            $transactionId = (string) match ($transactionType) {

                'Production' => $document->outputNo,

                'GRN' => $document->grnNo,

                'Transfer' => $document->transferNo,

                'Receive' => $document->invoiceNo,

                default => throw new \RuntimeException(
                    "Unsupported labour transaction type: {$transactionType}"
                ),
            };


            /*
            |--------------------------------------------------------------------------
            | Qty
            |--------------------------------------------------------------------------
            */

            $qty ??= match ($transactionType) {

                'GRN' =>
                    (float) $document
                        ->items()
                        ->sum('acceptedQty'),

                'Receive' =>
                    (float) $document
                        ->details()
                        ->sum('receiveQty'),

                default => null,
            };


            /*
            |--------------------------------------------------------------------------
            | Payload
            |--------------------------------------------------------------------------
            */

            $payload = [

                'transactionType' =>
                    $transactionType,

                'transactionId' =>
                    $transactionId,

                'workType' =>
                    config(
                        "labour_accounts.work_types.{$transactionType}",
                        $transactionType
                    ),

                'mapFromScmIds' => true,
            ];


            if ($qty !== null && $qty > 0) {
                $payload['qty'] = $qty;
            }


            /*
            |--------------------------------------------------------------------------
            | Send to Accounts
            |--------------------------------------------------------------------------
            */

            $result = $this->labourBillService
                ->post($payload);


            /*
            |--------------------------------------------------------------------------
            | Logging
            |--------------------------------------------------------------------------
            */

            Log::info('LABOUR_BILL_POST_RESULT', [

                'transactionType' =>
                    $transactionType,

                'transactionId' =>
                    $transactionId,

                'documentId' =>
                    $document->getKey(),

                'posted' =>
                    $result['posted'] ?? false,

                'skipped' =>
                    $result['skipped'] ?? false,

                'message' =>
                    $result['message'] ?? null,

                'result' =>
                    $result,
            ]);


            return array_merge(
                [
                    'success' =>
                        (bool) ($result['posted'] ?? false),
                ],
                $result
            );

        } catch (Throwable $e) {

            report($e);

            Log::error(
                'LABOUR_BILL_POST_FAILED',
                [
                    'transactionType' =>
                        $transactionType,

                    'documentId' =>
                        $document->getKey(),

                    'error' =>
                        $e->getMessage(),

                    'exception' =>
                        get_class($e),

                    'file' =>
                        $e->getFile(),

                    'line' =>
                        $e->getLine(),
                ]
            );


            return [

                'success' => false,

                'posted' => false,

                'skipped' => false,

                'reason' => 'exception',

                'message' =>
                    $e->getMessage(),

                // Remove from production later if you don't
                // want file/line visible in API response.
                'debug' => [

                    'exception' =>
                        get_class($e),

                    'file' =>
                        $e->getFile(),

                    'line' =>
                        $e->getLine(),
                ],
            ];
        }
    }


    /**
     * Existing silent/background style.
     *
     * Can still be used by other callers.
     */
    public function queue(
        string $transactionType,
        Model $document,
        ?float $qty = null
    ): void {

        DB::afterCommit(function () use (
            $transactionType,
            $document,
            $qty
        ) {

            $this->postNow(
                $transactionType,
                $document,
                $qty
            );
        });
    }
}