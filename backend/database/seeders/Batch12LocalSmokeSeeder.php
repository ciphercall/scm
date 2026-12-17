<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\User;
use App\Models\Vendor;
use App\Models\Warranty;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class Batch12LocalSmokeSeeder extends Seeder
{
    private const COMPANY_NAME = 'Batch 12 Smoke Company';
    private const SECTOR_NAME = 'Batch 12 Smoke Sector';
    private const PRODUCT_NAME = 'Batch 12 Smoke Product';
    private const VENDOR_CODE = 'VND-B12-LOCAL-001';
    private const SERIAL_NO = 'B12-SMOKE-SERIAL-001';

    public function run(): void
    {
        DB::transaction(function (): void {
            $user = User::query()->where('email', 'admin@demo.local')->first();

            if (!$user) {
                $user = User::query()->create([
                    'name' => 'System Admin',
                    'username' => 'admin',
                    'email' => 'admin@demo.local',
                    'password' => Hash::make('password'),
                    'status' => 1,
                    'isSuperAdmin' => '1',
                    'isAdmin' => '1',
                    'isBanned' => '0',
                ]);
            }

            $company = Company::query()->updateOrCreate(
                ['nameEn' => self::COMPANY_NAME],
                [
                    'status' => 'approved',
                    'email' => 'batch12.smoke.company@example.test',
                    'phone' => '01700000012',
                    'addressEn' => 'Batch 12 smoke fixture company',
                ]
            );

            $sector = Sector::query()->updateOrCreate(
                [
                    'companyId' => $company->id,
                    'name' => self::SECTOR_NAME,
                ],
                [
                    'isFarm' => 0,
                    'isSalesPoint' => 0,
                    'salesPointName' => null,
                    'description' => 'Batch 12 smoke fixture sector',
                    'status' => 'approved',
                ]
            );

            $vendor = Vendor::query()->updateOrCreate(
                ['vendor_code' => self::VENDOR_CODE],
                [
                    'company_id' => $company->id,
                    'legal_name' => 'Batch 12 Local Vendor Ltd.',
                    'display_name' => 'Batch 12 Local Vendor',
                    'phone' => '01700000013',
                    'email' => 'batch12.local.vendor@example.test',
                    'vendor_category' => 'Local',
                    'vendor_type' => 'supplier',
                    'status' => 'active',
                    'payment_term_days' => 30,
                    'credit_limit' => 0,
                    'default_currency' => 'BDT',
                    'approval_status' => 'approved',
                    'risk_level' => 'low',
                    'search_text' => 'Batch 12 Local Vendor',
                ]
            );

            $product = Product::query()->updateOrCreate(
                [
                    'companyId' => $company->id,
                    'productName' => self::PRODUCT_NAME,
                ],
                [
                    'productType' => 'material',
                    'basePrice' => 1250,
                    'batchNo' => 'B12-STOCK-BATCH',
                    'crBy' => (string) $user->id,
                    'appBy' => (string) $user->id,
                    'status' => 'approved',
                ]
            );

            Stock::query()->updateOrCreate(
                [
                    'companyId' => $company->id,
                    'sectorId' => $sector->id,
                    'productId' => $product->id,
                    'batchNo' => 'B12-STOCK-BATCH',
                    'lotNo' => null,
                ],
                [
                    'quantity' => 25,
                    'reservedQty' => 0,
                    'availableQty' => 25,
                    'inTransitQty' => 0,
                    'onOrderQty' => 0,
                    'uom' => 'pcs',
                    'serialNo' => null,
                    'unitCost' => 1250,
                    'totalValue' => 31250,
                    'status' => 'available',
                    'lastMovementAt' => now(),
                    'lastMovementType' => 'seed',
                ]
            );

            Warranty::query()->updateOrCreate(
                ['serialNo' => self::SERIAL_NO],
                [
                    'companyId' => $company->id,
                    'productId' => $product->id,
                    'vendorId' => $vendor->id,
                    'batchNo' => 'B12-STOCK-BATCH',
                    'assetTag' => 'B12-SMOKE-ASSET-001',
                    'purchaseDate' => now()->subDays(7)->toDateString(),
                    'warrantyStartDate' => now()->subDays(7)->toDateString(),
                    'warrantyEndDate' => now()->addYear()->toDateString(),
                    'warrantyMonths' => 12,
                    'warrantyType' => 'vendor',
                    'status' => 'active',
                    'remarks' => 'Batch 12 smoke fixture warranty',
                    'createdBy' => $user->id,
                ]
            );
        });
    }
}