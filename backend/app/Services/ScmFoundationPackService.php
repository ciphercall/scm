<?php

namespace App\Services;

use App\Http\Resources\VendorSelectorResource;
use App\Models\Category;
use App\Models\Company;
use App\Models\Department;
use App\Models\Project;
use App\Models\Sector;
use App\Models\SubCategory;
use App\Models\Unit;
use App\Models\Vendor;

class ScmFoundationPackService
{
    public function buildPack(): array
    {
        $companies = Company::query()
            ->select('id', 'nameEn', 'nameBn')
            ->orderBy('nameEn')
            ->orderBy('nameBn')
            ->get()
            ->map(fn (Company $company) => [
                'id' => (int) $company->id,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
            ])
            ->values();

        $sectors = Sector::query()
            ->select('id', 'companyId', 'name', 'salesPointName', 'sectorType', 'storeType', 'isFarm')
            ->orderBy('name')
            ->orderBy('salesPointName')
            ->get()
            ->map(fn (Sector $sector) => [
                'id' => (int) $sector->id,
                'companyId' => $sector->companyId !== null ? (int) $sector->companyId : null,
                'name' => $sector->name,
                'salesPointName' => $sector->salesPointName,
                'sectorType' => $sector->sectorType,
                'storeType' => $sector->storeType,
                'isFarm' => (bool) $sector->isFarm,
            ])
            ->values();

        $departments = Department::query()
            ->select('id', 'name')
            ->orderBy('name')
            ->get()
            ->map(fn (Department $department) => [
                'id' => (int) $department->id,
                'name' => $department->name,
            ])
            ->values();

        $projects = Project::query()
            ->select('id', 'companyId', 'sectorId', 'projectName', 'projectCode')
            ->orderBy('projectName')
            ->orderBy('projectCode')
            ->get()
            ->map(fn (Project $project) => [
                'id' => (int) $project->id,
                'companyId' => $project->companyId !== null ? (int) $project->companyId : null,
                'sectorId' => $project->sectorId !== null ? (int) $project->sectorId : null,
                'projectName' => $project->projectName,
                'projectCode' => $project->projectCode,
            ])
            ->values();

        $units = Unit::query()
            ->select('id', 'name')
            ->orderBy('name')
            ->get()
            ->map(fn (Unit $unit) => [
                'id' => (int) $unit->id,
                'name' => $unit->name,
            ])
            ->values();

        $categories = Category::query()
            ->select('id', 'name')
            ->orderBy('name')
            ->get()
            ->map(fn (Category $category) => [
                'id' => (int) $category->id,
                'name' => $category->name,
            ])
            ->values();

        $subCategories = SubCategory::query()
            ->select('id', 'categoryId', 'subCategoryName')
            ->orderBy('subCategoryName')
            ->get()
            ->map(fn (SubCategory $subCategory) => [
                'id' => (int) $subCategory->id,
                'categoryId' => $subCategory->categoryId !== null ? (int) $subCategory->categoryId : null,
                'subCategoryName' => $subCategory->subCategoryName,
            ])
            ->values();

        $vendors = Vendor::query()
            ->select('id', 'vendor_code', 'legal_name', 'display_name', 'vendor_category', 'vendor_type', 'approval_status', 'status', 'company_id')
            ->latest()
            ->limit(200)
            ->get();

        return [
            'companies' => $companies,
            'sectors' => $sectors,
            'departments' => $departments,
            'projects' => $projects,
            'units' => $units,
            'categories' => $categories,
            'subCategories' => $subCategories,
            'vendors' => VendorSelectorResource::collection($vendors)->resolve(),
        ];
    }
}
