<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockValuation extends Model
{
    use HasFactory;

    protected $guarded = ['id'];
    protected $casts = [
        'periodStart' => \App\Casts\DateOnlyCast::class,
        'periodEnd' => \App\Casts\DateOnlyCast::class,
        'valuationDate' => \App\Casts\DateOnlyCast::class,
        'isPeriodClosed' => 'boolean',
        'costLayers' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

     public function product(): BelongsTo { return $this->belongsTo(Product::class, 'productId'); }

    public function sector(): BelongsTo { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function company(): BelongsTo { return $this->belongsTo(Company::class, 'companyId'); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'createdBy'); }

    public function calculateFifo(): float 
    { 
        $total = 0;
        if (is_array($this->costLayers)) {
            foreach ($this->costLayers as $layer) {
                $total += ($layer['qty'] * $layer['cost']);
            }
        }
        return (float) $total;
    }

    public function calculateLifo(): float 
{ 
    $total = 0.0;
    
    if (!is_array($this->costLayers) || empty($this->costLayers)) {
        return 0.0;
    }

    $reversedLayers = array_reverse($this->costLayers);

    foreach ($reversedLayers as $layer) {
        $total += ($layer['qty'] * $layer['cost']);
    }

    return (float) $total;
}

    public function addCostLayer(float $qty, float $cost): void
    {
        $layers = $this->costLayers ?? [];
        $layers[] = ['qty' => $qty, 'cost' => $cost, 'date' => now()->toDateTimeString()];
        $this->update(['costLayers' => $layers]);
    }

    public function consumeFIFO(float $qty): array
    {
        return $this->consumeLayers($qty, false);
    }

    public function consumeLIFO(float $qty): array
    {
        return $this->consumeLayers($qty, true);
    }

    protected function consumeLayers(float $qty, bool $reverse): array
    {
        $layers = is_array($this->costLayers) ? $this->costLayers : [];

        if ($reverse) {
            $layers = array_reverse($layers);
        }

        $remainingToConsume = $qty;
        $consumed = [];

        foreach ($layers as $layer) {
            if ($remainingToConsume <= 0) {
                break;
            }

            $availableQty = (float) ($layer['remainingQty'] ?? $layer['qty'] ?? $layer['quantity'] ?? 0);
            if ($availableQty <= 0) {
                continue;
            }

            $unitCost = (float) ($layer['unitCost'] ?? $layer['cost'] ?? 0);
            if ($unitCost === 0.0 && !empty($layer['quantity']) && !empty($layer['totalCost'])) {
                $unitCost = (float) $layer['totalCost'] / (float) $layer['quantity'];
            }

            $consumeQty = min($availableQty, $remainingToConsume);
            $consumed[] = [
                'quantity' => $consumeQty,
                'unitCost' => $unitCost,
                'totalCost' => $consumeQty * $unitCost,
            ];

            $remainingToConsume -= $consumeQty;
        }

        return $consumed;
    }

    // public function consumeCostLayer(float $qty): void 
    // {
    //     $layers = $this->costLayers;
    //     $remainingToConsume = $qty;

    //     foreach ($layers as &$layer) {
    //         if ($remainingToConsume <= 0) break;
    //         $consume = min($layer['qty'], $remainingToConsume);
    //         $layer['qty'] -= $consume;
    //         $remainingToConsume -= $consume;
    //     }

    //     $this->costLayers = array_filter($layers, fn($l) => $l['qty'] > 0);
    //     $this->totalValue = $this->calculateFifo();
    //     $this->save();
    // }

    public function consumeCostLayer(float $qty, string $method = 'fifo'): void 
    {
        $layers = $this->costLayers;
        $remainingToConsume = $qty;

        if ($method === 'lifo') {
            $layers = array_reverse($layers);
        }

        foreach ($layers as &$layer) {
            if ($remainingToConsume <= 0) break;
            $consume = min($layer['qty'], $remainingToConsume);
            $layer['qty'] -= $consume;
            $remainingToConsume -= $consume;
        }

        if ($method === 'lifo') {
            $layers = array_reverse($layers);
        }

        $this->costLayers = array_filter($layers, fn($l) => $l['qty'] > 0);
        
        $this->totalValue = ($method === 'lifo') ? $this->calculateLifo() : $this->calculateFifo();
        $this->save();
    }

    public function getValuation(): float
    {
        return (float) $this->totalValue;
    }

    public function closePeriod(): void
    {
        $this->update(['isPeriodClosed' => true]);
    }
}