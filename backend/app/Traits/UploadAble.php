<?php

namespace App\Traits;

use App\Support\ImageEngineUnavailableException;
use App\Support\StorageWriteFailedException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Intervention\Image\Encoders\AutoEncoder;
use Intervention\Image\Encoders\WebpEncoder;
use Intervention\Image\Laravel\Facades\Image;

trait UploadAble
{
    public function uploadOne(UploadedFile $file, int $width, int $height, string $folder = 'images/', bool $originalExtension = false, int $quality = 90)
    {
        $generateName = date('Ymdhms') . Str::random(6);
        $absoluteFolder = public_path($folder);

        if (! File::exists($absoluteFolder)) {
            try {
                File::makeDirectory($absoluteFolder, 0775, true);
            } catch (\Throwable $exception) {
                throw StorageWriteFailedException::forPath($absoluteFolder, $exception);
            }
        }

        if (! is_writable($absoluteFolder)) {
            throw StorageWriteFailedException::forPath($absoluteFolder);
        }

        if ($originalExtension) {
            $generateNameWithExt = '/' . $generateName . '.' . $file->getClientOriginalExtension();
            $encoder = new AutoEncoder(quality: $quality);
        } else {
            if (! $this->supportsWebpEncoding()) {
                throw ImageEngineUnavailableException::webp();
            }

            $generateNameWithExt = '/' . $generateName . '.webp';
            $encoder = new WebpEncoder(quality: $quality);
        }

        $targetPath = public_path($folder . $generateNameWithExt);

        try {
            $image = Image::read($file);

            if ($width > 0 && $height > 0) {
                // Aspect-preserving fit within the box (do not upscale).
                $image->scaleDown(width: $width, height: $height);
            }

            $image->encode($encoder)->save($targetPath);
        } catch (\Throwable $exception) {
            throw StorageWriteFailedException::forPath($targetPath, $exception);
        }

        if (! File::exists($targetPath)) {
            throw StorageWriteFailedException::forPath($targetPath);
        }

        return $generateNameWithExt;
    }

    protected function supportsWebpEncoding(): bool
    {
        if (! function_exists('imagewebp')) {
            return false;
        }

        if (defined('IMG_WEBP') && function_exists('gd_info')) {
            $gdInfo = gd_info();

            return ! empty($gdInfo['WebP Support']);
        }

        return true;
    }

    /**
     * @param null $path
     * @param string $disk
     */
    public function deleteOne($directory, $filename)
    {
        File::delete(public_path($directory . $filename));
    }
}
