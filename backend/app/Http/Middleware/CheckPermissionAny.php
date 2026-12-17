<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/**
 * OR-gate: allow if the user has any of the listed permissions.
 * Used for cross-module form lookup GETs (e.g. QC create loading a PO).
 */
class CheckPermissionAny
{
    public function handle(Request $request, Closure $next, string ...$requiredPermissions)
    {
        $user = $request->user() ?? auth()->user();

        if (!$user) {
            return response()->json([
                'status' => 'error',
                'message' => 'Unauthenticated.',
                'code' => 401,
            ], 401);
        }

        if ((bool) $user->isSuperAdmin) {
            return $next($request);
        }

        $required = $this->normalizeRequiredPermissions($requiredPermissions);

        if (empty($required)) {
            return $next($request);
        }

        $granted = $user->rolePermissionNames();

        foreach ($required as $permission) {
            if (in_array($permission, $granted, true)) {
                return $next($request);
            }
        }

        return response()->json([
            'status' => 'error',
            'message' => 'You do not have permission to access this resource.',
            'requiredPermission' => $required[0],
            'requiredAnyOf' => $required,
            'code' => 403,
        ], 403);
    }

    private function normalizeRequiredPermissions(array $requiredPermissions): array
    {
        $normalized = [];

        foreach ($requiredPermissions as $permission) {
            $value = trim($permission);

            if ($value !== '') {
                $normalized[] = $value;
            }
        }

        return array_values(array_unique($normalized));
    }
}
