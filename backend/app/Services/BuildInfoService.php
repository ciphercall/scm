<?php

namespace App\Services;

use Symfony\Component\Process\Process;

class BuildInfoService
{
    public function current(): array
    {
        $updater = $this->readShaFile(base_path('.scm-auto-update-sha'));
        if ($updater !== null) {
            return [
                'backendSha' => $updater,
                'source' => 'updater',
            ];
        }

        $image = $this->readShaFile(base_path('.scm-image-sha'));
        if ($image !== null) {
            return [
                'backendSha' => $image,
                'source' => 'image',
            ];
        }

        $git = $this->gitHead();
        if ($git !== null) {
            return [
                'backendSha' => $git,
                'source' => 'git',
            ];
        }

        return [
            'backendSha' => null,
            'source' => 'unknown',
        ];
    }

    private function readShaFile(string $path): ?string
    {
        if (! is_readable($path)) {
            return null;
        }

        $raw = @file_get_contents($path);
        if ($raw === false) {
            return null;
        }

        return $this->normalizeSha($raw);
    }

    private function gitHead(): ?string
    {
        if (! is_dir(base_path('.git'))) {
            return null;
        }

        $process = new Process(['git', 'rev-parse', 'HEAD'], base_path());
        $process->setTimeout(3);

        try {
            $process->run();
        } catch (\Throwable) {
            return null;
        }

        if (! $process->isSuccessful()) {
            return null;
        }

        return $this->normalizeSha($process->getOutput());
    }

    private function normalizeSha(string $raw): ?string
    {
        $sha = strtolower(preg_replace('/\s+/', '', $raw) ?? '');

        if (preg_match('/^[0-9a-f]{40}$/', $sha) !== 1) {
            return null;
        }

        return $sha;
    }
}
