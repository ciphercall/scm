<?php

namespace App\Support;

use RuntimeException;

/**
 * Thrown when the public storage link (public/storage -> storage/app/public)
 * is missing. The API maps this to 507 STORAGE_UNLINKED so the UI can say
 * "file storage is not linked on the server" instead of showing a CORS or
 * network error.
 */
class StorageUnlinkedException extends RuntimeException
{
    public static function forPath(string $path): self
    {
        return new self("Public storage link is missing or broken (expected at {$path}). Run `php artisan storage:link`.");
    }
}
