<?php

namespace App\Http\Middleware;

use App\Support\ApiError;
use Closure;
use Exception;
use PHPOpenSourceSaver\JWTAuth\Exceptions\TokenExpiredException;
use PHPOpenSourceSaver\JWTAuth\Exceptions\TokenInvalidException;
use PHPOpenSourceSaver\JWTAuth\Facades\JWTAuth;
use PHPOpenSourceSaver\JWTAuth\Http\Middleware\BaseMiddleware;


class JwtMiddleware extends BaseMiddleware
{

    /**
     * Handle an incoming request.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  \Closure  $next
     * @return mixed
     */
    public function handle($request, Closure $next)
    {
        try {
            JWTAuth::parseToken()->authenticate();
        } catch (Exception $e) {
            if ($e instanceof TokenExpiredException) {
                return ApiError::unauthorized(
                    ApiError::TOKEN_EXPIRED,
                    'Your session has expired. Please sign in again.'
                );
            }

            if ($e instanceof TokenInvalidException) {
                return ApiError::unauthorized(
                    ApiError::TOKEN_INVALID,
                    'Your session is no longer valid. Please sign in again.'
                );
            }

            return ApiError::unauthorized(
                ApiError::TOKEN_MISSING,
                'You are not signed in. Please sign in to continue.'
            );
        }
        return $next($request);
    }
}
