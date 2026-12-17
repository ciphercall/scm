<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('user_data_access')) {
            DB::table('user_data_access')
                ->whereIn('accessType', ['sbu', 'cost_center'])
                ->delete();

            $this->setUserDataAccessTypes(['sector', 'zone', 'company', 'project']);
        }

        $this->dropForeignKeyColumns('product_requests', ['costCenterId', 'sbuId']);
        $this->dropForeignKeyColumns('purchase_requisitions', ['costCenterId', 'sbuId']);
        $this->dropForeignKeyColumns('purchase_orders', ['costCenterId']);
        $this->dropForeignKeyColumns('material_issues', ['costCenterId', 'sbuId']);
        $this->dropForeignKeyColumns('material_returns', ['sbuId']);
        $this->dropForeignKeyColumns('projects', ['costCenterId', 'sbuId']);
        $this->dropStringColumn('supplier_invoices', 'costCenter');
        $this->dropForeignKeyColumns('cost_centers', ['sbuId']);

        if (Schema::hasTable('cost_centers')) {
            Schema::drop('cost_centers');
        }

        if (Schema::hasTable('sbus')) {
            Schema::drop('sbus');
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('user_data_access')) {
            DB::table('user_data_access')
                ->where('accessType', 'project')
                ->delete();

            $this->setUserDataAccessTypes(['sector', 'zone', 'company', 'sbu', 'cost_center']);
        }

        Schema::create('sbus', function (Blueprint $table) {
            $table->id();
            $table->string('sbuCode')->unique();
            $table->string('sbuName');
            $table->string('sbuNameBn')->nullable();
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('parentId')->nullable()->constrained('sbus');
            $table->text('description')->nullable();
            $table->enum('status', ['active', 'inactive'])->default('active');
            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('cost_centers', function (Blueprint $table) {
            $table->id();
            $table->string('costCenterCode')->unique();
            $table->string('costCenterName');
            $table->string('costCenterNameBn')->nullable();
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('sbuId')->nullable()->constrained('sbus');
            $table->foreignId('sectorId')->nullable()->constrained('sectors');
            $table->foreignId('departmentId')->nullable()->constrained('departments');
            $table->decimal('budget', 15, 2)->default(0);
            $table->text('description')->nullable();
            $table->enum('status', ['active', 'inactive'])->default('active');
            $table->foreignId('createdBy')->constrained('users');
            $table->timestamps();
            $table->softDeletes();
        });

        $this->restoreForeignKeyColumn('projects', 'sbuId', 'sbus');
        $this->restoreForeignKeyColumn('projects', 'costCenterId', 'cost_centers');
        $this->restoreForeignKeyColumn('product_requests', 'costCenterId', 'cost_centers', after: 'departmentId');
        $this->restoreForeignKeyColumn('product_requests', 'sbuId', 'sbus', after: 'projectId');
        $this->restoreForeignKeyColumn('purchase_requisitions', 'costCenterId', 'cost_centers', after: 'departmentId');
        $this->restoreForeignKeyColumn('purchase_requisitions', 'sbuId', 'sbus', after: 'projectId');
        $this->restoreForeignKeyColumn('purchase_orders', 'costCenterId', 'cost_centers', after: 'sectorId');
        $this->restoreForeignKeyColumn('material_issues', 'sbuId', 'sbus', after: 'departmentId');
        $this->restoreForeignKeyColumn('material_issues', 'costCenterId', 'cost_centers', after: 'sbuId');
        $this->restoreForeignKeyColumn('material_returns', 'sbuId', 'sbus', after: 'departmentId');
        $this->restoreStringColumn('supplier_invoices', 'costCenter', after: 'accountId');
    }

    private function dropForeignKeyColumns(string $tableName, array $columns): void
    {
        if (! Schema::hasTable($tableName)) {
            return;
        }

        Schema::table($tableName, function (Blueprint $table) use ($tableName, $columns) {
            foreach ($columns as $column) {
                if (! Schema::hasColumn($tableName, $column)) {
                    continue;
                }

                $table->dropConstrainedForeignId($column);
            }
        });
    }

    private function dropStringColumn(string $tableName, string $column): void
    {
        if (! Schema::hasTable($tableName) || ! Schema::hasColumn($tableName, $column)) {
            return;
        }

        Schema::table($tableName, function (Blueprint $table) use ($column) {
            $table->dropColumn($column);
        });
    }

    private function restoreForeignKeyColumn(string $tableName, string $column, string $constrainedTable, ?string $after = null): void
    {
        if (! Schema::hasTable($tableName) || Schema::hasColumn($tableName, $column)) {
            return;
        }

        Schema::table($tableName, function (Blueprint $table) use ($column, $constrainedTable, $after) {
            $definition = $table->foreignId($column)->nullable();

            if ($after !== null) {
                $definition->after($after);
            }

            $definition->constrained($constrainedTable);
        });
    }

    private function restoreStringColumn(string $tableName, string $column, ?string $after = null): void
    {
        if (! Schema::hasTable($tableName) || Schema::hasColumn($tableName, $column)) {
            return;
        }

        Schema::table($tableName, function (Blueprint $table) use ($column, $after) {
            $definition = $table->string($column)->nullable();

            if ($after !== null) {
                $definition->after($after);
            }
        });
    }

    private function setUserDataAccessTypes(array $types): void
    {
        if (! Schema::hasTable('user_data_access')) {
            return;
        }

        $quotedTypes = implode(', ', array_map(static fn (string $type) => "'{$type}'", $types));
        $driver = DB::getDriverName();

        if ($driver === 'mysql') {
            DB::statement("ALTER TABLE user_data_access MODIFY accessType ENUM({$quotedTypes}) NOT NULL");

            return;
        }

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE user_data_access ALTER COLUMN "accessType" TYPE VARCHAR(255)');
            $this->dropPostgresAccessTypeConstraints();
            DB::statement("ALTER TABLE user_data_access ADD CONSTRAINT user_data_access_access_type_check CHECK (\"accessType\" IN ({$quotedTypes}))");

            return;
        }
    }

    private function dropPostgresAccessTypeConstraints(): void
    {
        $constraints = DB::select(<<<'SQL'
            SELECT conname
            FROM pg_constraint
            WHERE conrelid = 'user_data_access'::regclass
              AND pg_get_constraintdef(oid) ILIKE '%accessType%'
        SQL);

        foreach ($constraints as $constraint) {
            DB::statement(sprintf(
                'ALTER TABLE user_data_access DROP CONSTRAINT IF EXISTS "%s"',
                $constraint->conname
            ));
        }
    }
};