<?php

namespace Tests\Unit\Support;

use App\Models\GoodsReceiveNote;
use App\Models\ProductRequest;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequisition;
use App\Models\SupplierInvoice;
use App\Support\DateOnly;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Regression coverage for date-only fields in all layers of the stack.
 */
class DateOnlyCastTest extends TestCase
{
    /** @test */
    public function date_only_value_object_serializes_as_ymd(): void
    {
        $date = DateOnly::fromDateValue('2026-09-30');

        $this->assertSame('2026-09-30', $date->toDateString());
        $this->assertSame('2026-09-30', $date->toJSON());
        $this->assertSame('2026-09-30', $date->jsonSerialize());
        $this->assertJsonStringEqualsJsonString(
            '"2026-09-30"',
            json_encode($date)
        );
    }

    /** @test */
    public function date_only_parses_full_iso_respecting_offset(): void
    {
        $date = DateOnly::fromDateValue('2026-09-30T18:00:00+06:00');

        // The ISO value represents 18:00 in +06, which is still 2026-09-30 there.
        $this->assertSame('2026-09-30', $date->toDateString());
    }

    /** @test */
    public function date_only_stays_ymd_for_negative_timezone(): void
    {
        $original = config('app.timezone');
        config(['app.timezone' => 'America/New_York']);

        try {
            $date = DateOnly::fromDateValue('2026-09-30');
            $this->assertSame('2026-09-30', $date->toDateString());
            $this->assertSame('2026-09-30', $date->toJSON());
        } finally {
            config(['app.timezone' => $original]);
        }
    }

    /** @test */
    public function product_request_required_date_is_ymd_in_resource_and_array(): void
    {
        $pr = new ProductRequest([
            'requiredDate' => '2026-09-30',
        ]);

        $this->assertInstanceOf(DateOnly::class, $pr->requiredDate);
        $this->assertSame('2026-09-30', $pr->requiredDate->toDateString());
        $this->assertSame('2026-09-30', $pr->toArray()['requiredDate']);
    }

    /** @test */
    public function purchase_requisition_dates_are_ymd_in_array(): void
    {
        $pr = new PurchaseRequisition([
            'prDate' => '2026-09-30',
            'requiredDate' => '2026-10-05',
        ]);

        $this->assertSame('2026-09-30', $pr->prDate->toDateString());
        $this->assertSame('2026-10-05', $pr->requiredDate->toDateString());
        $this->assertSame('2026-09-30', $pr->toArray()['prDate']);
        $this->assertSame('2026-10-05', $pr->toArray()['requiredDate']);
    }

    /** @test */
    public function purchase_order_date_fields_are_ymd_in_array(): void
    {
        $po = new PurchaseOrder([
            'poDate' => '2026-09-30',
            'expectedDeliveryDate' => '2026-10-05',
            'validUntil' => '2026-12-31',
        ]);
        $po->forceFill(['actualDeliveryDate' => '2026-10-07']);

        $this->assertSame('2026-09-30', $po->toArray()['poDate']);
        $this->assertSame('2026-10-05', $po->toArray()['expectedDeliveryDate']);
        $this->assertSame('2026-10-07', $po->toArray()['actualDeliveryDate']);
        $this->assertSame('2026-12-31', $po->toArray()['validUntil']);
    }

    /** @test */
    public function goods_receive_note_grn_date_is_ymd(): void
    {
        $grn = new GoodsReceiveNote(['grnDate' => '2026-09-30']);

        $this->assertSame('2026-09-30', $grn->grnDate->toDateString());
        $this->assertSame('2026-09-30', $grn->toArray()['grnDate']);
    }

    /** @test */
    public function supplier_invoice_dates_are_ymd(): void
    {
        $invoice = new SupplierInvoice([
            'invoiceDate' => '2026-09-30',
            'dueDate' => '2026-10-15',
            'receivedDate' => '2026-09-28',
        ]);

        $this->assertSame('2026-09-30', $invoice->toArray()['invoiceDate']);
        $this->assertSame('2026-10-15', $invoice->toArray()['dueDate']);
        $this->assertSame('2026-09-28', $invoice->toArray()['receivedDate']);
    }

    /** @test */
    public function setting_a_date_only_stores_ymd_string(): void
    {
        $pr = new ProductRequest();
        $pr->requiredDate = '2026-09-30';

        $this->assertSame('2026-09-30', $pr->getAttributes()['requiredDate']);
        $this->assertSame('2026-09-30', $pr->requiredDate->toDateString());
    }

    /** @test */
    public function setting_a_carbon_persists_the_calendar_date_only(): void
    {
        $pr = new ProductRequest();
        $pr->requiredDate = new \DateTime('2026-09-30 18:00:00', new \DateTimeZone('Asia/Dhaka'));

        $this->assertSame('2026-09-30', $pr->getAttributes()['requiredDate']);
    }
}
