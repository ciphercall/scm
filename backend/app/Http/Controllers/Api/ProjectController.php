<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProjectRequest;
use App\Http\Requests\UpdateProjectRequest;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProjectController extends Controller
{
    private const PROJECT_COLUMNS = [
        'id',
        'projectCode',
        'projectName',
        'projectNameBn',
        'companyId',
        'sectorId',
        'startDate',
        'endDate',
        'budget',
        'spent',
        'description',
        'status',
        'managerId',
        'createdBy',
        'created_at',
        'updated_at',
    ];

    private const COMPACT_RELATIONS = [
        'company:id,nameEn,nameBn',
        'sector:id,name,companyId',
        'manager:id,emp_id,first_name,last_name,email',
        'creator:id,name,email',
    ];

    /**
     * Display a listing of the resource.
     */
    public function index(Request $request): JsonResponse
    {
        $limit = $this->resolvePaginationLimit($request, 50, 200);
        $search = trim((string) $request->input('search', ''));

        $query = Project::query()
            ->select(self::PROJECT_COLUMNS)
            ->with(self::COMPACT_RELATIONS);

        if ($request->filled('companyId') || $request->filled('company_id')) {
            $query->where('companyId', $request->input('companyId', $request->input('company_id')));
        }

        if ($request->filled('sectorId') || $request->filled('sector_id')) {
            $query->where('sectorId', $request->input('sectorId', $request->input('sector_id')));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($search !== '') {
            $query->where(function ($builder) use ($search) {
                $builder->where('projectCode', 'LIKE', "%{$search}%")
                    ->orWhere('projectName', 'LIKE', "%{$search}%")
                    ->orWhere('projectNameBn', 'LIKE', "%{$search}%");
            });
        }

        $projects = $query->latest()->paginate($limit);

        return response()->json([
            'message' => 'Success!',
            'data' => ProjectResource::collection($projects->getCollection())->resolve($request),
            'meta' => $this->paginationMeta($projects),
        ], 200);
    }

    public function selector(Request $request): JsonResponse
    {
        $limit = $this->resolvePaginationLimit($request, 200, 500);
        $search = trim((string) $request->input('search', ''));

        $query = Project::query()
            ->select([
                'id',
                'projectCode',
                'projectName',
                'projectNameBn',
                'companyId',
                'sectorId',
                'status',
            ]);

        if ($request->filled('companyId') || $request->filled('company_id')) {
            $query->where('companyId', $request->input('companyId', $request->input('company_id')));
        }

        if ($request->filled('sectorId') || $request->filled('sector_id')) {
            $query->where('sectorId', $request->input('sectorId', $request->input('sector_id')));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($search !== '') {
            $query->where(function ($builder) use ($search) {
                $builder->where('projectCode', 'LIKE', "%{$search}%")
                    ->orWhere('projectName', 'LIKE', "%{$search}%")
                    ->orWhere('projectNameBn', 'LIKE', "%{$search}%");
            });
        }

        $projects = $query->orderBy('projectName')->paginate($limit);

        return response()->json([
            'message' => 'Success!',
            'data' => $projects->getCollection()->map(fn (Project $project): array => [
                'id' => $project->id,
                'value' => $project->id,
                'label' => trim(($project->projectName ?: 'Project ' . $project->id) . ($project->projectCode ? ' - ' . $project->projectCode : '')),
                'projectCode' => $project->projectCode,
                'projectName' => $project->projectName,
                'projectNameBn' => $project->projectNameBn,
                'companyId' => $project->companyId,
                'sectorId' => $project->sectorId,
                'status' => $project->status,
            ])->values(),
            'meta' => $this->paginationMeta($projects),
        ], 200);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreProjectRequest $request): JsonResponse
    {
        try {
            $project = Project::create([
                'projectCode' => $request->projectCode,
                'projectName' => $request->projectName,
                'projectNameBn' => $request->projectNameBn,
                'companyId' => $request->companyId,
                'sectorId' => $request->sectorId,
                'startDate' => $request->startDate,
                'endDate' => $request->endDate,
                'budget' => $request->budget ?? 0,
                'spent' => $request->spent ?? 0,
                'description' => $request->description,
                'status' => $request->status ?? 'planning',
                'managerId' => $request->managerId,
                'createdBy' => auth()->id() ?? $request->input('createdBy'),
            ]);

            $project->load(self::COMPACT_RELATIONS);

            return response()->json([
                'message' => 'Project created successfully',
                'data' => new ProjectResource($project),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Display the specified resource.
     */
    public function show(Project $project): ProjectResource|JsonResponse
    {
        if (!$project) {
            return response()->json(['message' => 'Project not found'], 404);
        }

        $project->load(self::COMPACT_RELATIONS);

        return new ProjectResource($project);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(UpdateProjectRequest $request, Project $project): JsonResponse
    {
        try {
            $project->update([
                'projectCode' => $request->projectCode,
                'projectName' => $request->projectName,
                'projectNameBn' => $request->projectNameBn,
                'companyId' => $request->companyId,
                'sectorId' => $request->sectorId,
                'startDate' => $request->startDate,
                'endDate' => $request->endDate,
                'budget' => $request->budget ?? $project->budget,
                'spent' => $request->spent ?? $project->spent,
                'description' => $request->description,
                'status' => $request->status ?? $project->status,
                'managerId' => $request->managerId ?? $project->managerId,
            ]);

            $project->load(self::COMPACT_RELATIONS);

            return response()->json([
                'message' => 'Project updated successfully',
                'data' => new ProjectResource($project),
            ], 200);
        } catch (\Exception $exception) {
            return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Project $project): JsonResponse
    {
        if (!$project) {
            return response()->json(['message' => 'Project not found'], 404);
        }

        $project->delete();

        return response()->json([
            'message' => 'Project deleted successfully',
        ], 200);
    }
}
