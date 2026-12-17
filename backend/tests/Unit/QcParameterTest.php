<?php

namespace Tests\Unit;

use App\Models\QcParameter;
use Tests\TestCase;

class QcParameterTest extends TestCase
{
    public function test_numeric_value_respects_tolerance(): void
    {
        $parameter = new QcParameter([
            'dataType' => 'numeric',
            'minValue' => 10,
            'maxValue' => 20,
            'tolerance' => 10,
            'isMandatory' => true,
            'failOnOutOfRange' => true,
        ]);

        $this->assertTrue($parameter->validateValue(9));
        $this->assertTrue($parameter->validateValue(20));
        $this->assertFalse($parameter->validateValue(22));
    }

    public function test_select_value_requires_option_match(): void
    {
        $parameter = new QcParameter([
            'dataType' => 'select',
            'options' => ['good', 'acceptable', 'damaged'],
            'isMandatory' => true,
        ]);

        $this->assertTrue($parameter->validateValue('good'));
        $this->assertFalse($parameter->validateValue('unknown'));
    }

    public function test_scope_accessor_reports_product_or_category(): void
    {
        $productParam = new QcParameter(['productId' => 7, 'categoryId' => null]);
        $categoryParam = new QcParameter(['productId' => null, 'categoryId' => 9]);
        $orphanParam = new QcParameter(['productId' => null, 'categoryId' => null]);

        $this->assertSame('product', $productParam->scope);
        $this->assertSame('category', $categoryParam->scope);
        $this->assertNull($orphanParam->scope);
    }
}
