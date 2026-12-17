<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class CheckPermission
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
            if (!in_array($permission, $granted, true)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'You do not have permission to access this resource.',
                    'requiredPermission' => $permission,
                    'code' => 403,
                ], 403);
            }
        }

        return $next($request);
    }

    private function normalizeRequiredPermissions(array $requiredPermissions): array
    {
        $normalized = [];

        if (count($requiredPermissions) === 2
            && !str_contains($requiredPermissions[0], '.')
            && !str_contains($requiredPermissions[1], '.')
        ) {
            return [trim($requiredPermissions[0]).'.'.trim($requiredPermissions[1])];
        }

        foreach ($requiredPermissions as $permission) {
            $value = trim($permission);

            if ($value !== '') {
                $normalized[] = $value;
            }
        }

        return array_values(array_unique($normalized));
    }
}