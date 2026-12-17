<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Append-only serial lifecycle ledger.
 * referenceId always stores the MAIN document/header ID.
 */
class InventorySerialTransaction extends Model
{
    protected $table = 'inventory_serials_transactions';

    public const TYPE_QC_RECEIVED = 'qc_received';
    public const TYPE_QC_PASSED = 'qc_passed';
    public const TYPE_QC_REJECTED = 'qc_rejected';

    public const TYPE_GRN_RECEIVED = 'grn_received';
    public const TYPE_STOCK_IN = 'stock_in';

    public const TYPE_TRANSFER_OUT = 'transfer_out';
    public const TYPE_TRANSFER_RECEIVE = 'transfer_receive';

    public const TYPE_ISSUE = 'issue';
    public const TYPE_RETURN = 'return';
    public const TYPE_CUSTODY_ASSIGN = 'custody_assign';

    public const TYPE_WARRANTY_CLAIM = 'warranty_claim';
    public const TYPE_WARRANTY_SENT = 'warranty_sent';
    public const TYPE_WARRANTY_RECEIVED = 'warranty_received';

    public const TYPE_REPAIR_SENT = 'repair_sent';
    public const TYPE_REPAIR_RECEIVED = 'repair_received';

    public const TYPE_ADJUSTMENT = 'adjustment';
    public const TYPE_DAMAGED = 'damaged';
    public const TYPE_LOST = 'lost';
    public const TYPE_DISPOSED = 'disposed';

    public const TYPE_QUARANTINE_IN = 'quarantine_in';
    public const TYPE_QUARANTINE_OUT = 'quarantine_out';

    public const REFERENCE_QC = 'qc';
    public const REFERENCE_GRN = 'grn';
    public const REFERENCE_STOCK_TRANSFER = 'stock_transfer';
    public const REFERENCE_STOCK_RECEIVE = 'stock_receive';
    public const REFERENCE_MATERIAL_ISSUE = 'material_issue';
    public const REFERENCE_MATERIAL_RETURN = 'material_return';
    public const REFERENCE_WARRANTY_CLAIM = 'warranty_claim';
    public const REFERENCE_REPAIR = 'repair';
    public const REFERENCE_MANUAL = 'manual';
    public const REFERENCE_STOCK_CUSTODY = 'stock_custody';
    public const REFERENCE_STOCK = 'stock';
    public const REFERENCE_QUARANTINE = 'quarantine';

    /**
     * referenceType => [header table, human-readable document-number column].
     *
     * IMPORTANT:
     * Adjust only table/number-column names that differ in your project.
     * referenceId itself always remains the MAIN/header record ID.
     */
    public const REFERENCE_NUMBER_COLUMNS = [
        self::REFERENCE_QC             => ['qc_inspections', 'inspectionNo'],
       self::REFERENCE_STOCK_RECEIVE  => ['stock_receives', 'invoiceNo'],
        self::REFERENCE_STOCK_TRANSFER => ['stock_transfers', 'transferNo'],
        self::REFERENCE_MATERIAL_ISSUE => ['material_issues', 'issueNo'],
        self::REFERENCE_MATERIAL_RETURN => ['material_returns', 'returnNo'],

        // Add/adjust these when the exact header names are confirmed:
        // self::REFERENCE_STOCK_RECEIVE   => ['stock_receives', 'receiveNumber'],
        // self::REFERENCE_MATERIAL_RETURN => ['material_returns', 'returnNumber'],
        // self::REFERENCE_WARRANTY_CLAIM  => ['warranty_claims', 'claimNumber'],
        // self::REFERENCE_REPAIR          => ['repairs', 'repairNumber'],
    ];

    protected $fillable = [
    'companyId',
    'serialId',
    'productId',
    'transactionType',
    'referenceType',
    'referenceId',
    'fromSectorId',
    'toSectorId',
    'fromStockId',
    'toStockId',
    'fromHolderType',
    'fromHolderId',
    'toHolderType',
    'toHolderId',
    'transactionDate',
    'status',
    'remarks',
    'created_by',
    'approved_by',
    'approved_at',
];

    protected $casts = [
        'transactionDate' => 'datetime',
    ];

    public function serial(): BelongsTo
    {
        return $this->belongsTo(InventorySerial::class, 'serialId');
    }
}
