<?php

namespace Tests\Unit;

use App\Models\VendorProductPrice;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class VendorProductPriceTest extends TestCase
{
    public function test_price_breaks_are_applied(): void
    {
        $price = new VendorProductPrice([
            'unitPrice' => 100,
            'priceBreaks' => [
                ['min' => 10, 'max' => 19, 'price' => 90],
                ['min' => 20, 'price' => 80],
            ],
        ]);

        $this->assertSame(100.0, $price->getPriceForQuantity(5));
        $this->assertSame(90.0, $price->getPriceForQuantity(15));
        $this->assertSame(80.0, $price->getPriceForQuantity(25));
    }

    public function test_effective_date_window_is_respected(): void
    {
        $price = new VendorProductPrice([
            'unitPrice' => 100,
            'isActive' => true,
            'effectiveFrom' => Carbon::today(),
            'effectiveTo' => Carbon::today()->addDays(5),
        ]);

        $this->assertTrue($price->isEffective());
        $this->assertFalse($price->isEffective(Carbon::today()->addDays(10)));
    }
}
