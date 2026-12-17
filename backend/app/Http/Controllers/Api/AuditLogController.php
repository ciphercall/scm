<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    public function index(Request $request)
    {
        try {
            $limit = min((int) $request->input('limit', 50), 500);
            $auditLogs = AuditLog::with(['company', 'createdBy'])->latest()->paginate($limit);
            return response()->json([
                'data' => $auditLogs->items(),
                'meta' => [
                    'current_page' => $auditLogs->currentPage(),
                    'last_page'    => $auditLogs->lastPage(),
                    'per_page'     => $auditLogs->perPage(),
                    'total'        => $auditLogs->total(),
                ],
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve audit logs');
        }
    }

    public function show($id)
    {
        try {
            $auditLog = AuditLog::with(['company', 'createdBy'])->find($id);
            if (!$auditLog) {
                return \App\Support\ApiError::notFound('Audit Log not found');
            }
            return response()->json(['data' => $auditLog], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve audit log');
        }
    }

    public function store(Request $request)
    {
        $validatedData = $request->validate([
            'company_id' => 'required|exists:companies,id',
            'crBy' => 'required|exists:users,id',
            'action' => 'required|string',
            'description' => 'nullable|string',
        ]);

        try {
            $auditLog = AuditLog::create($validatedData);
            return response()->json(['data' => $auditLog], 201);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to create audit log');
        }
    }

    public function update(Request $request, $id)
    {
        $validatedData = $request->validate([
            'company_id' => 'required|exists:companies,id',
            'crBy' => 'required|exists:users,id',
            'action' => 'required|string',
            'description' => 'nullable|string',
        ]);

        try {
            $auditLog = AuditLog::find($id);
            if (!$auditLog) {
                return \App\Support\ApiError::notFound('Audit Log not found');
            }
            $auditLog->update($validatedData);
            return response()->json(['data' => $auditLog], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to update audit log');
        }
    }

    public function destroy($id)
    {
        try {
            $auditLog = AuditLog::find($id);
            if (!$auditLog) {
                return \App\Support\ApiError::notFound('Audit Log not found');
            }
            $auditLog->delete();
            return response()->json(['message' => 'Audit Log deleted successfully'], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to delete audit log');
        }
    }

    public function getAuditLogsByModel($model_type, $model_id)
    {
        try {
            $auditLogs = AuditLog::with(['company', 'createdBy'])
                ->where('model_type', $model_type)
                ->where('model_id', $model_id)
                ->get();
            return response()->json(['data' => $auditLogs], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve audit logs by model');
        }
    }
}
