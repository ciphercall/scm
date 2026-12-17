<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up()
    {
        DB::statement("
            CREATE VIEW bank_account_ledger_view AS
            SELECT
                bank_lists.id AS \"bankListId\",
                bank_lists.\"bankName\",
                bank_lists.\"shortName\",
                bank_lists.\"accountNo\",
                bank_lists.\"companyId\",
                companies.\"nameEn\" AS \"companyNameEn\",
                bank_lists.\"bankaAccountType\",
                account_ledger_name.opening_balance,
                account_ledger_name.current_balance,
                account_ledger_name.\"chicksCurrentBalance\",
                account_ledger_name.\"othersPCurrentBalance\",
                account_ledger_name.id AS \"chartOfHeadId\"
            FROM
                bank_lists
            JOIN
                account_ledger_name
            ON
                account_ledger_name.\"partyId\" = bank_lists.id
            LEFT JOIN
                companies
            ON
                bank_lists.\"companyId\" = companies.id
            WHERE
                account_ledger_name.\"partyType\" = 'B';
        ");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement("DROP VIEW IF EXISTS bank_account_ledger_view");

    }
};
