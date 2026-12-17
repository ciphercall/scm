<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Supplier invoice three-way match
    |--------------------------------------------------------------------------
    |
    | When false, approval is allowed from verified / mismatch / three_way_match_pending
    | without requiring a matched status. Re-enable after partial-GRN match logic is finalized.
    |
    */
    'supplier_invoice_three_way_match_enabled' => env('SCM_SUPPLIER_INVOICE_THREE_WAY_MATCH_ENABLED', false),
];
