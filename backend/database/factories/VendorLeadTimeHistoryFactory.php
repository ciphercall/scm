<?php

namespace Database\Factories;

use App\Models\Product;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\VendorLeadTimeHistory>
 */
class VendorLeadTimeHistoryFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $product = Product::query()->first() ?? Product::query()->create([
            'productName' => $this->faker->words(2, true),
        ]);

        $vendor = Vendor::query()->first() ?? Vendor::query()->create([
            'display_name' => $this->faker->company(),
            'phone' => $this->faker->unique()->phoneNumber(),
        ]);

        return [
            'vendorId' => $vendor->id,
            'poId' => $this->faker->numberBetween(1, 5000),
            'productId' => $product->id,
            'orderDate' => now()->subDays(7)->toDateString(),
            'expectedDate' => now()->addDays(7)->toDateString(),
            'actualDeliveryDate' => null,
            'expectedLeadDays' => 14,
            'actualLeadDays' => null,
            'varianceDays' => null,
            'remarks' => $this->faker->sentence(),
            'createdBy' => User::factory(),
        ];
    }
}
