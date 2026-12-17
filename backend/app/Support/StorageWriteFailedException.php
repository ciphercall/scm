<?php

namespace App\Support;

use RuntimeException;

/**
 * Thrown when a file write to a disk failed for a server-side reason
 * (permissions, disk full, read-only mount). Mapped to 507 STORAGE_WRITE_FAILED.
 */
class StorageWriteFailedException extends RuntimeException
{
    public static function forPath(string $path, ?\Throwable $previous = null): self
    {
        return new self("Failed to write file to storage: {$path}", 0, $previous);
    }
}
