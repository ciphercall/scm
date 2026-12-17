<?php

namespace App\Support;

use RuntimeException;

/**
 * Thrown when the PHP image engine cannot satisfy the request
 * (GD built without WebP, corrupt image). Mapped to 500 IMAGE_ENGINE_UNAVAILABLE
 * so the operator is told to fix the image build rather than the upload.
 */
class ImageEngineUnavailableException extends RuntimeException
{
    public static function webp(): self
    {
        return new self('The PHP image engine has no WebP support (GD built without libwebp). Rebuild the PHP image with libwebp enabled.');
    }

    public static function forFile(string $name, ?\Throwable $previous = null): self
    {
        return new self("The image engine could not read the uploaded file: {$name}", 0, $previous);
    }
}
