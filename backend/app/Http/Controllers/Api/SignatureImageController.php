<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\Log;

class SignatureImageController extends Controller
{
    public function show(string $filename)
    {
        $filename = basename($filename);

        $directory = trim(
            config('imagepath.signature'),
            '/'
        );

        $path = public_path(
            $directory . '/' . $filename
        );

        // Check physical file
        if (!is_file($path) || !is_readable($path)) {
            Log::warning('Signature image not found', [
                'filename' => $filename,
                'path' => $path,
            ]);

            abort(404, 'Signature image not found');
        }

        // Read original signature
        $contents = file_get_contents($path);

        if ($contents === false) {
            abort(500, 'Unable to read signature image');
        }

        // Convert WEBP / JPEG / PNG to PNG
        $image = @imagecreatefromstring($contents);

        if ($image === false) {
            Log::warning('Invalid signature image', [
                'filename' => $filename,
            ]);

            abort(422, 'Invalid signature image');
        }

        // Preserve transparent background
        imagealphablending($image, false);
        imagesavealpha($image, true);

        ob_start();

        $success = imagepng($image);

        $png = ob_get_clean();

        imagedestroy($image);

        if (!$success || !$png) {
            abort(500, 'Signature conversion failed');
        }

        return response($png, 200, [
            'Content-Type' => 'image/png',
            'Content-Disposition' => 'inline',
            'Cache-Control' => 'private, no-store',
            'Access-Control-Allow-Origin' => '*',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}