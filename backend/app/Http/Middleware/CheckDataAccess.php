<?php

namespace App\Http\Middleware;

use App\Models\UserDataAccess;
use App\Services\DataAccessService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckDataAccess
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(
        Request $request,
        Closure $next,
        ?string $accessType = null,
        string $action = 'view',
        string $accessIdParam = 'accessId'
    ): Response
    {
        $userId = auth()->id();

        if (!$userId) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $accessType = $accessType ?? $request->input('accessType');
        $accessId = $request->route($accessIdParam) ?? $request->input($accessIdParam);

        if (!$accessType || !$accessId) {
            $accessRecordId = $request->route('user_data_access');

            if ($accessRecordId) {
                $record = UserDataAccess::query()->find($accessRecordId);
                $accessType = $record?->accessType ?? $accessType;
                $accessId = $record?->accessId ?? $accessId;
            }
        }

        if (!$accessType || !$accessId) {
            return \App\Support\ApiError::make(
                \App\Support\ApiError::VALIDATION_FAILED,
                'A data-access check requires both an access type and an access ID. If you reached this from a link, refresh and try again.',
                422
            );
        }

        $service = app(DataAccessService::class);

        if (!$service->canUserAccess($userId, $accessType, (int) $accessId, $action)) {
            return \App\Support\ApiError::forbidden();
        }

        return $next($request);
    }
}
