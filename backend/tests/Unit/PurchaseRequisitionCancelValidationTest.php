<?php

namespace Tests\Unit;

use App\Services\PurchaseRequisitionService;
use PHPUnit\Framework\TestCase;

class PurchaseRequisitionCancelValidationTest extends TestCase
{
    public function test_cancel_method_exists_on_service(): void
    {
        $this->assertTrue(
            method_exists(PurchaseRequisitionService::class, 'cancel'),
        );
    }

    public function test_revert_linked_product_requests_method_exists(): void
    {
        $reflection = new \ReflectionClass(PurchaseRequisitionService::class);

        $this->assertTrue($reflection->hasMethod('revertLinkedProductRequests'));
    }
}
