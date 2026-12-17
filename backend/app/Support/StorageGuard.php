<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;

/**
 * One place to verify the public disk before/after writing a file.
 *
 * Laravel's `public` disk is normally configured with `'throw' => false`,
 * which makes `store()` return `false` on failure instead of raising. That is
 * the root cause of "successful" uploads whose file never existed, later
 * surfacing as a broken image or a CORS-looking download error. Upload code
 * must call `assertLinked()` first and check each return value.
 */
class StorageGuard
{
    public static function disk(): string
    {
        return 'public';
    }

    public static function linkPath(): string
    {
        return public_path('storage');
    }

    public static function isLinked(): bool
    {
        $link = self::linkPath();

        return is_link($link) || is_dir($link);
    }

    /**
     * @throws StorageUnlinkedException
     */
    public static function assertLinked(): void
    {
        if (! self::isLinked()) {
            throw StorageUnlinkedException::forPath(self::linkPath());
        }
    }

    public static function root(): string
    {
        return storage_path('app/public');
    }

    public static function isWritable(): bool
    {
        $root = self::root();

        if (! is_dir($root)) {
            return @mkdir($root, 0775, true) && is_writable($root);
        }

        return is_writable($root);
    }

    /**
     * Persist an uploaded file and return the relative path.
     * Throws instead of silently returning false.
     *
     * @param  \Illuminate\Http\UploadedFile  $file
     * @param  string  $folder
     * @return string
     *
     * @throws StorageUnlinkedException|StorageWriteFailedException
     */
    public static function store($file, string $folder): string
    {
        self::assertLinked();

        $path = $file->store($folder, self::disk());

        if ($path === false || $path === '') {
            throw StorageWriteFailedException::forPath($folder);
        }

        return $path;
    }

    /**
     * Write raw contents (used by Intervention/GD pipelines).
     *
     * @throws StorageUnlinkedException|StorageWriteFailedException
     */
    public static function put(string $path, string $contents): bool
    {
        self::assertLinked();

        $saved = Storage::disk(self::disk())->put($path, $contents);

        if ($saved === false) {
            throw StorageWriteFailedException::forPath($path);
        }

        return true;
    }

    public static function exists(?string $path): bool
    {
        if ($path === null || $path === '') {
            return false;
        }

        return self::isLinked() && Storage::disk(self::disk())->exists($path);
    }

    /**
     * Build a public URL only when the file is actually present.
     */
    public static function url(?string $path): ?string
    {
        if (! self::exists($path)) {
            return null;
        }

        return Storage::disk(self::disk())->url($path);
    }

    /**
     * Images stored directly under public_path (legacy upload folders) bypass
     * the storage link, so check the real file instead of assuming it exists.
     */
    public static function publicFileExists(?string $folder, ?string $file): bool
    {
        if ($file === null || $file === '') {
            return false;
        }

        $relative = ltrim(trim((string) $folder, '/').'/'.ltrim($file, '/'), '/');

        return is_file(public_path($relative));
    }
}
