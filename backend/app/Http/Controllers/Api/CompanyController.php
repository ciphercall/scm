<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CompanyRequest;
use App\Http\Resources\CompanyListResource;
use App\Http\Resources\CompanyResource;
use App\Http\Resources\CompanySelectorResource;
use App\Models\Company;
use App\Traits\UploadAble;
use Illuminate\Http\Request;

class CompanyController extends Controller
{
    use UploadAble;

    public function index(Request $request)
    {
        $query = Company::query();

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($builder) use ($search) {
                $builder
                    ->where('nameEn', 'like', "%{$search}%")
                    ->orWhere('nameBn', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('mobile', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('website', 'like', "%{$search}%")
                    ->orWhere('tin', 'like', "%{$search}%")
                    ->orWhere('bin', 'like', "%{$search}%");
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        $companies = $query
            ->with([
                'creator:id,name,username',
                'updater:id,name,username',
                'submitter:id,name,username',
                'approver:id,name,username',
            ])
            ->latest()
            ->get();

        if ($companies->isEmpty()) {
            return response()->json(['message' => 'No company found'], 200);
        }
        return CompanyListResource::collection($companies);
    }

    public function selector()
    {
        $companies = Company::query()
            ->select('id', 'nameEn', 'nameBn', 'status')
            ->latest()
            ->get();

        return CompanySelectorResource::collection($companies);
    }


    public function store(CompanyRequest $request)
    {
        try {
            $validated = $request->validated();
            $company = new Company();

            $company->nameEn = $validated['nameEn'];
            $company->nameBn = $validated['nameBn'] ?? null;
            $company->sloganEn = $validated['sloganEn'];
            $company->sloganBn = $validated['sloganBn'] ?? null;
            $company->mobile = $validated['mobile'];
            $company->phone = $validated['phone'];
            $company->email = $validated['email'];
            $company->website = $validated['website'];

            if ($request->hasFile('image')) {
                $filename = $this->uploadOne($request->image, 300, 300, config('imagepath.company'));
                $company->image = $filename;
            }
            $company->tin = $validated['tin'];
            $company->bin = $validated['bin'];
            $company->addressEn = $validated['addressEn'];
            $company->addressBn = $validated['addressBn'] ?? null;
            $company->comEx = $validated['comEx'] ?? null;
            $company->status = 'approved';
            $company->createdBy = auth()->id();

            $company->save();

            return response()->json([
                'message' => 'Company created successfully',
                'data' => new CompanyResource($company),
            ], 200);
        } catch (\Exception $e) {
            // Handle the exception here
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function show($id)
    {
        $company = Company::find($id);
        if (!$company) {
            return response()->json(['message' => 'Company not found'], 404);
        }
        return new CompanyResource($company);
    }


    public function update(CompanyRequest $request, $id)
    {

        try {
            $validated = $request->validated();

            $company = Company::find($id);

            if (!$company) {
                return $this->sendError('Company not found.');
            }

            if ($request->hasFile('image')) {
                $filename = $this->uploadOne($request->image, 300, 300, config('imagepath.company'));
                if ($company->image) {
                    $this->deleteOne(config('imagepath.company'), $company->image);
                }
                $company->update(['image' => $filename]);
                unset($validated['image']);
            }

            if (! empty($validated)) {
                $company->fill($validated);
            }

            $company->updatedBy = auth()->id();
            $company->save();

            return response()->json([
                'message' => 'Company Updated successfully',
                'data' => new CompanyResource($company),
            ], 200);
        } catch (\Exception $e) {
            // Handle the exception here
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function statusUpdate(Request $request, $id)
    {
        $company = Company::find($id);
        $company->status = $request->status;
        $company->update();
        return response()->json([
            'message' => 'Company Status change successfully',
        ], 200);
    }
    public function destroy($id)
    {
        $company = Company::find($id);
        if (!$company) {
            return response()->json(['message' => 'Company not found'], 404);
        }
        if ($company->image) {
            $this->deleteOne(config('imagepath.company'), $company->image);
        }
        $company->delete();
        return response()->json([
            'message' => 'Company deleted successfully',
        ], 200);
    }

    //company approved
    public function getComList()
    {
        $comList = Company::where('status', 'approved')
            ->select('id', 'nameEn', 'nameBn', 'phone','mobile')
            ->orderBy('id', 'desc')
            ->get();

        return response()->json([
            'data' => $comList
        ], 200);
    }

}
