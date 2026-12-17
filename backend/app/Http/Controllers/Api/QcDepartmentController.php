<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\QcDepartmentResource;
use App\Models\QcDepartment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class QcDepartmentController extends Controller
{
    private const DEPARTMENT_COLUMNS = [
        'id', 'code', 'name', 'nameBn', 'description', 'icon', 'color', 'isActive',
        'createdBy', 'updatedBy', 'submittedBy', 'approvedBy', 'created_at', 'updated_at',
    ];

    private const COMPACT_RELATIONS = [
        'categories:id,name',
        'creator:id,name,username',
        'updater:id,name,username',
        'submitter:id,name,username',
        'approver:id,name,username',
    ];

    private const DETAIL_RELATIONS = [
        'categories:id,name',
        'users:id,name,username,email',
        'creator:id,name,username',
        'updater:id,name,username',
        'submitter:id,name,username',
        'approver:id,name,username',
    ];

    /* ─── List ───────────────────────────────────── */

    public function index(Request $request)
    {
        $query = QcDepartment::query()
            ->select(self::DEPARTMENT_COLUMNS)
            ->with(self::COMPACT_RELATIONS)
            ->withCount(['inspections', 'parameters', 'users']);

        if ($request->filled('active')) {
            $query->where('isActive', filter_var($request->active, FILTER_VALIDATE_BOOLEAN));
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));

            $query->where(function ($builder) use ($search) {
                $builder->where('code', 'LIKE', "%{$search}%")
                    ->orWhere('name', 'LIKE', "%{$search}%")
                    ->orWhereHas('categories', fn ($categoryQuery) =>
                        $categoryQuery->where('name', 'LIKE', "%{$search}%")
                    );
            });
        }

        $departments = $query->orderBy('name')->get();

        return QcDepartmentResource::collection($departments);
    }

    /* ─── Show ───────────────────────────────────── */

    public function show(QcDepartment $qcDepartment)
    {
        $qcDepartment->load(self::DETAIL_RELATIONS)
            ->loadCount(['inspections', 'parameters', 'users']);

        return new QcDepartmentResource($qcDepartment);
    }

    /* ─── Create ─────────────────────────────────── */

    public function store(Request $request)
    {
        $data = $request->validate([
            'code'          => ['required', 'string', 'max:20', Rule::unique('qc_departments', 'code')],
            'name'          => ['required', 'string', 'max:120'],
            'nameBn'        => ['nullable', 'string', 'max:120'],
            'description'   => ['nullable', 'string'],
            'icon'          => ['nullable', 'string', 'max:80'],
            'color'         => ['nullable', 'string', 'max:20'],
            'isActive'      => ['nullable', 'boolean'],
            'categoryIds'   => ['nullable', 'array'],
            'categoryIds.*' => ['integer', 'exists:categories,id'],
        ]);

        return DB::transaction(function () use ($data, $request) {
            $dept = QcDepartment::create([
                ...\Illuminate\Support\Arr::except($data, ['categoryIds']),
                'createdBy' => $request->user()?->id,
            ]);

            if (!empty($data['categoryIds'])) {
                $dept->categories()->sync($data['categoryIds']);
            }

            $dept->load(self::DETAIL_RELATIONS)
                ->loadCount(['inspections', 'parameters', 'users']);

            return new QcDepartmentResource($dept);
        });
    }

    /* ─── Update ─────────────────────────────────── */

    public function update(Request $request, QcDepartment $qcDepartment)
    {
        $data = $request->validate([
            'code'          => ['sometimes', 'string', 'max:20', Rule::unique('qc_departments', 'code')->ignore($qcDepartment->id)],
            'name'          => ['sometimes', 'string', 'max:120'],
            'nameBn'        => ['nullable', 'string', 'max:120'],
            'description'   => ['nullable', 'string'],
            'icon'          => ['nullable', 'string', 'max:80'],
            'color'         => ['nullable', 'string', 'max:20'],
            'isActive'      => ['nullable', 'boolean'],
            'categoryIds'   => ['nullable', 'array'],
            'categoryIds.*' => ['integer', 'exists:categories,id'],
        ]);

        return DB::transaction(function () use ($data, $qcDepartment, $request) {
            $qcDepartment->update([
                ...\Illuminate\Support\Arr::except($data, ['categoryIds']),
                'updatedBy' => $request->user()?->id,
            ]);

            if (array_key_exists('categoryIds', $data)) {
                $qcDepartment->categories()->sync($data['categoryIds'] ?? []);
            }

            $qcDepartment->load(self::DETAIL_RELATIONS)
                ->loadCount(['inspections', 'parameters', 'users']);

            return new QcDepartmentResource($qcDepartment);
        });
    }

    /* ─── Delete ─────────────────────────────────── */

    public function destroy(QcDepartment $qcDepartment)
    {
        $qcDepartment->delete();

        return response()->json(['message' => 'QC Department deleted']);
    }

    /* ─── Toggle active ──────────────────────────── */

    public function activate(QcDepartment $qcDepartment)
    {
        $qcDepartment->activate();

        return new QcDepartmentResource(
            $qcDepartment->fresh()->load(self::DETAIL_RELATIONS)->loadCount(['inspections', 'parameters', 'users'])
        );
    }

    public function deactivate(QcDepartment $qcDepartment)
    {
        $qcDepartment->deactivate();

        return new QcDepartmentResource(
            $qcDepartment->fresh()->load(self::DETAIL_RELATIONS)->loadCount(['inspections', 'parameters', 'users'])
        );
    }

    /* ─── User management ────────────────────────── */

    public function assignUsers(Request $request, QcDepartment $qcDepartment)
    {
        $data = $request->validate([
            'users'              => ['required', 'array', 'min:1'],
            'users.*.userId'     => ['required', 'integer', 'exists:users,id'],
            'users.*.canInspect' => ['nullable', 'boolean'],
            'users.*.canApprove' => ['nullable', 'boolean'],
            'users.*.canManage'  => ['nullable', 'boolean'],
        ]);

        $syncData = [];
        foreach ($data['users'] as $u) {
            $syncData[$u['userId']] = [
                'canInspect' => $u['canInspect'] ?? true,
                'canApprove' => $u['canApprove'] ?? false,
                'canManage'  => $u['canManage']  ?? false,
                'assignedBy' => $request->user()?->id,
            ];
        }

        $qcDepartment->users()->sync($syncData);

        $qcDepartment->load(self::DETAIL_RELATIONS)
            ->loadCount(['inspections', 'parameters', 'users']);

        return new QcDepartmentResource($qcDepartment);
    }

    public function removeUser(QcDepartment $qcDepartment, int $userId)
    {
        $qcDepartment->users()->detach($userId);

        return response()->json(['message' => 'User removed from department']);
    }

    /* ─── User's departments ─────────────────────── */

    public function myDepartments(Request $request)
    {
        $userId = $request->user()?->id;

        if (!$userId) {
            return response()->json(['data' => []]);
        }

        $departments = QcDepartment::query()
            ->select(self::DEPARTMENT_COLUMNS)
            ->where('isActive', true)
            ->whereHas('users', fn ($q) => $q->where('users.id', $userId))
            ->with(self::COMPACT_RELATIONS)
            ->withCount(['inspections', 'parameters', 'users'])
            ->orderBy('name')
            ->get();

        return QcDepartmentResource::collection($departments);
    }

    /* ─── Dashboard summary ──────────────────────── */

    public function summary(Request $request)
    {
        $departments = QcDepartment::query()
            ->select(self::DEPARTMENT_COLUMNS)
            ->with(self::COMPACT_RELATIONS)
            ->withCount([
                'inspections',
                'inspections as pendingInspections' => fn ($q) => $q->where('status', 'pending'),
                'inspections as completedInspections' => fn ($q) => $q->where('status', 'completed'),
                'inspections as passedInspections' => fn ($q) => $q->where('result', 'passed'),
                'inspections as failedInspections' => fn ($q) => $q->where('result', 'failed'),
                'parameters',
                'users',
            ])
            ->orderBy('name')
            ->get();

        $activeDepartments = $departments->where('isActive', true);

        $totals = [
            'totalDepartments'  => $departments->count(),
            'activeDepartments' => $activeDepartments->count(),
            'inactiveDepartments' => max($departments->count() - $activeDepartments->count(), 0),
            'totalInspections'  => $activeDepartments->sum('inspections_count'),
            'pendingInspections' => $activeDepartments->sum('pendingInspections'),
            'completedInspections' => $activeDepartments->sum('completedInspections'),
            'passedInspections' => $activeDepartments->sum('passedInspections'),
            'failedInspections' => $activeDepartments->sum('failedInspections'),
            'passRate' => $activeDepartments->sum('completedInspections') > 0
                ? round($activeDepartments->sum('passedInspections') / $activeDepartments->sum('completedInspections') * 100, 1)
                : 0,
        ];

        return response()->json([
            'totals'      => $totals,
            'departments' => QcDepartmentResource::collection($departments),
        ]);
    }
}
