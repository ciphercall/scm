<?php

namespace Tests\Unit;

use App\Services\UnitConversionService;
use App\Services\UomResolverService;
use PHPUnit\Framework\TestCase;

class UnitConversionServiceTest extends TestCase
{
    public function test_same_uom_returns_factor_one(): void
    {
        $service = new UnitConversionService(new UomResolverService());
        $reflection = new \ReflectionClass($service);
        $method = $reflection->getMethod('factorBetween');
        $method->setAccessible(true);

        $this->assertSame(1.0, $method->invoke($service, 5, 5, null));
    }

    public function test_uom_resolver_normalizes_line_item_with_factor_one_by_default(): void
    {
        $resolver = new UomResolverService();
        $normalized = $resolver->normalizeLineItem([
            'productId' => 1,
            'quantity' => 10,
            'uomId' => 3,
        ], 1);

        $this->assertSame(3, $normalized['uomId']);
        $this->assertSame(10.0, $normalized['baseQuantity']);
        $this->assertSame(1.0, $normalized['conversionFactor']);
    }

    public function test_uom_resolver_reads_requested_qty_field(): void
    {
        $resolver = new UomResolverService();

        $this->assertSame(4.0, $resolver->resolveLineQuantity(['requestedQty' => 4]));
    }
}
