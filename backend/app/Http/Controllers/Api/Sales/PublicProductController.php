<?php

namespace App\Http\Controllers\Api\Sales;

use App\Http\Controllers\Controller;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

class PublicProductController extends Controller
{
    /** Product columns returned as-is (output keys are snake_case). */
    private const FIELDS = [
        'companyId', 'productType', 'sn', 'qrCode', 'batchNo', 'brand', 'brandId', 'variant', 'barcode',
        'defaultBatchNo', 'hasBatchTracking', 'hasExpiryTracking', 'hasSerialTracking', 'shelfLifeDays',
        'reorderLevel', 'minQuantity', 'maxQuantity', 'overHeadCost', 'safetyStock', 'leadTimeDays',
        'qcRequired', 'qcParameters', 'qcSamplingMethod', 'storageCondition', 'storageTemp',
        'handlingInstructions', 'warrantyMonths', 'warrantyPolicy', 'hasWarranty', 'weight', 'weightUnit',
        'length', 'width', 'height', 'dimensionUnit', 'costingMethod', 'lastPurchasePrice',
        'averagePurchasePrice', 'abcClass', 'isConsumable', 'isAsset', 'isService', 'preferredVendorId',
        'basePrice', 'sizeOrWeight', 'shortName', 'oldProductId', 'productForm', 'warranty', 'minStock',
        'description', 'status', 'isRawMaterial', 'isScaleable', 'isForeign',
    ];

    public function index(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        $limit = max(1, min((int) $request->input('limit', 1000), 5000));

        $products = Product::query()
            ->where('status', 'approved')
            ->where(fn ($q) => $q->where('isSecretCode', false)->orWhereNull('isSecretCode'))
            ->with(['unit:id,name', 'category:id,name', 'subCategory:id,subCategoryName', 'childCategory:id,childCategoryName'])
            ->when($request->filled('company_id'), fn ($q) => $q->where('companyId', (int) $request->input('company_id')))
            ->when($request->filled('category_id'), fn ($q) => $q->where('categoryId', (int) $request->input('category_id')))
            ->when($request->filled('sub_category_id'), fn ($q) => $q->where('subCategoryId', (int) $request->input('sub_category_id')))
            ->when($request->filled('child_category_id'), fn ($q) => $q->where('childCategoryId', (int) $request->input('child_category_id')))
            ->when($request->filled('search'), function ($q) use ($request) {
                $term = '%' . addcslashes(trim((string) $request->input('search')), '\\%_') . '%';
                $q->where(fn ($w) => $w->where('productName', 'ILIKE', $term)->orWhere('shortName', 'ILIKE', $term));
            })
            ->when($request->filled('updated_since'), fn ($q) => $q->where('updated_at', '>=', $request->input('updated_since')))
            ->orderBy('productId')
            ->limit($limit)
            ->get()
            ->map(fn ($p) => $this->transform($p))
            ->values();

        return $this->cors(response()->json([
            'message' => 'Success!',
            'data' => $products,
        ]));
    }

    private function transform(Product $p): array
    {
        $row = [
            'id' => $p->id,
            'product_code' => $p->productId,
            'product_name' => $p->productName,
            'unit_id' => $p->unitId,
            'unit' => $p->unit?->name,
            'category_id' => $p->categoryId,
            'category_name' => $p->category?->name,
            'sub_category_id' => $p->subCategoryId,
            'sub_category_name' => $p->subCategory?->subCategoryName,
            'child_category_id' => $p->childCategoryId,
            'child_category_name' => $p->childCategory?->childCategoryName,
            'image' => $this->url($p->image),
            'multi_image' => collect($this->arr($p->multiImage))->map(fn ($f) => $this->url($f))->filter()->values(),
        ];

        foreach (self::FIELDS as $field) {
            $value = $p->{$field};
            $row[Str::snake($field)] = in_array($field, ['qcParameters', 'warrantyPolicy'], true) ? $this->arr($value) : $value;
        }

        $row['created_at'] = $p->created_at;
        $row['updated_at'] = $p->updated_at;

        return $row;
    }

    private function arr($value): array
    {
        if (is_string($value)) {
            $value = json_decode($value, true);
        }
        return is_array($value) ? $value : [];
    }

    private function url(?string $file): ?string
    {
        return $file ? asset(trim(config('imagepath.product'), '/') . '/' . ltrim($file, '/')) : null;
    }

    private function cors($response)
    {
        return $response
            ->header('Access-Control-Allow-Origin', '*')
            ->header('Access-Control-Allow-Methods', 'GET, OPTIONS')
            ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
    }
}