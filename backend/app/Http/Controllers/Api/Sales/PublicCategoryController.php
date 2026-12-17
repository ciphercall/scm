<?php

namespace App\Http\Controllers\Api\Sales;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\ChildCategory;
use App\Models\SubCategory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PublicCategoryController extends Controller
{
    /**
     * Combined: categories -> sub_categories -> child_categories (nested).
     * Params: company_id, status (active|all|...), updated_since
     */
    public function index(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        $status = $this->status($request);

        $kids = $this->byStatus(ChildCategory::query(), $status)
            ->orderBy('childCategoryName')
            ->get(['id', 'childCategoryName', 'subCategoryId', 'description', 'status', 'created_at', 'updated_at'])
            ->groupBy('subCategoryId');

        $subsByCategory = $this->byStatus(SubCategory::query(), $status)
            ->orderBy('subCategoryName')
            ->get(['id', 'subCategoryName', 'categoryId', 'description', 'status', 'created_at', 'updated_at'])
            ->map(fn ($s) => [
                'id' => $s->id,
                'category_id' => $s->categoryId,
                'name' => $s->subCategoryName,
                'description' => $s->description,
                'status' => $s->status,
                'created_at' => $s->created_at,
                'updated_at' => $s->updated_at,
                'child_categories' => ($kids[$s->id] ?? collect())->map(fn ($c) => $this->childRow($c))->values(),
            ])
            ->groupBy('category_id');

        $categories = $this->byStatus(Category::query(), $status)
            ->when($request->filled('company_id'), fn ($q) => $q->where('companyId', (int) $request->input('company_id')))
            ->when($request->filled('updated_since'), fn ($q) => $q->where('updated_at', '>=', $request->input('updated_since')))
            ->orderBy('name')
            ->get(['id', 'companyId', 'name', 'note', 'status', 'created_at', 'updated_at'])
            ->map(fn ($c) => $this->categoryRow($c) + [
                'sub_categories' => ($subsByCategory[$c->id] ?? collect())->values(),
            ])
            ->values();

        return $this->cors(response()->json(['message' => 'Success!', 'data' => $categories]));
    }

    /**
     * Categories only (flat).
     * Params: company_id, status, updated_since
     */
    public function categories(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        $data = $this->byStatus(Category::query(), $this->status($request))
            ->when($request->filled('company_id'), fn ($q) => $q->where('companyId', (int) $request->input('company_id')))
            ->when($request->filled('updated_since'), fn ($q) => $q->where('updated_at', '>=', $request->input('updated_since')))
            ->orderBy('name')
            ->get(['id', 'companyId', 'name', 'note', 'status', 'created_at', 'updated_at'])
            ->map(fn ($c) => $this->categoryRow($c))
            ->values();

        return $this->cors(response()->json(['message' => 'Success!', 'data' => $data]));
    }

    /**
     * Sub categories only (flat), with their category name.
     * Params: category_id, status, updated_since
     */
    public function subCategories(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        $rows = $this->byStatus(SubCategory::query(), $this->status($request))
            ->when($request->filled('category_id'), fn ($q) => $q->where('categoryId', (int) $request->input('category_id')))
            ->when($request->filled('updated_since'), fn ($q) => $q->where('updated_at', '>=', $request->input('updated_since')))
            ->orderBy('subCategoryName')
            ->get(['id', 'subCategoryName', 'categoryId', 'description', 'status', 'created_at', 'updated_at']);

        $categoryNames = Category::whereIn('id', $rows->pluck('categoryId')->unique())->pluck('name', 'id');

        $data = $rows->map(fn ($s) => [
            'id' => $s->id,
            'category_id' => $s->categoryId,
            'category_name' => $categoryNames[$s->categoryId] ?? null,
            'name' => $s->subCategoryName,
            'description' => $s->description,
            'status' => $s->status,
            'created_at' => $s->created_at,
            'updated_at' => $s->updated_at,
        ])->values();

        return $this->cors(response()->json(['message' => 'Success!', 'data' => $data]));
    }

    /**
     * Child categories only (flat), with their sub category and category.
     * Params: category_id, sub_category_id, status, updated_since
     */
    public function childCategories(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        $rows = $this->byStatus(ChildCategory::query(), $this->status($request))
            ->when($request->filled('sub_category_id'), fn ($q) => $q->where('subCategoryId', (int) $request->input('sub_category_id')))
            ->when($request->filled('category_id'), function ($q) use ($request) {
                $subIds = SubCategory::where('categoryId', (int) $request->input('category_id'))->pluck('id');
                $q->whereIn('subCategoryId', $subIds);
            })
            ->when($request->filled('updated_since'), fn ($q) => $q->where('updated_at', '>=', $request->input('updated_since')))
            ->orderBy('childCategoryName')
            ->get(['id', 'childCategoryName', 'subCategoryId', 'description', 'status', 'created_at', 'updated_at']);

        $subs = SubCategory::whereIn('id', $rows->pluck('subCategoryId')->unique())
            ->get(['id', 'subCategoryName', 'categoryId'])->keyBy('id');
        $categoryNames = Category::whereIn('id', $subs->pluck('categoryId')->unique())->pluck('name', 'id');

        $data = $rows->map(function ($c) use ($subs, $categoryNames) {
            $sub = $subs[$c->subCategoryId] ?? null;

            return $this->childRow($c) + [
                'sub_category_name' => $sub?->subCategoryName,
                'category_id' => $sub?->categoryId,
                'category_name' => $sub ? ($categoryNames[$sub->categoryId] ?? null) : null,
            ];
        })->values();

        return $this->cors(response()->json(['message' => 'Success!', 'data' => $data]));
    }

    private function categoryRow($c): array
    {
        return [
            'id' => $c->id,
            'company_id' => $c->companyId,
            'name' => $c->name,
            'note' => $c->note,
            'status' => $c->status,
            'created_at' => $c->created_at,
            'updated_at' => $c->updated_at,
        ];
    }

    private function childRow($c): array
    {
        return [
            'id' => $c->id,
            'sub_category_id' => $c->subCategoryId,
            'name' => $c->childCategoryName,
            'description' => $c->description,
            'status' => $c->status,
            'created_at' => $c->created_at,
            'updated_at' => $c->updated_at,
        ];
    }

    private function status(Request $request): string
    {
        return (string) $request->input('status', 'active');
    }

    private function byStatus($query, string $status)
    {
        return $query->when($status !== '' && $status !== 'all', fn ($q) => $q->where('status', $status));
    }

    private function cors($response)
    {
        return $response
            ->header('Access-Control-Allow-Origin', '*')
            ->header('Access-Control-Allow-Methods', 'GET, OPTIONS')
            ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
    }
}