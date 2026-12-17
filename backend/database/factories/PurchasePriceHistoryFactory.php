<?php

namespace Database\Factories;

use App\Models\Product;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\PurchasePriceHistory>
 */
class PurchasePriceHistoryFactory extends Factory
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
            'productId' => $product->id,
            'vendorId' => $vendor->id,
            'poId' => null,
            'unitPrice' => $this->faker->randomFloat(2, 1, 1000),
            'quantity' => $this->faker->randomFloat(4, 1, 100),
            'currency' => 'BDT',
            'priceDate' => now()->toDateString(),
            'remarks' => $this->faker->sentence(),
            'createdBy' => User::factory(),
        ];
    }
}
