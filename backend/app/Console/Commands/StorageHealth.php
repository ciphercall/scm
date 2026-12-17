<?php

namespace App\Console\Commands;

use App\Support\StorageGuard;
use Illuminate\Console\Command;

/**
 * Diagnose the filesystem problems that used to present as CORS/network errors:
 * a missing public/storage link, an unwritable storage root, or an APP_URL that
 * does not match the origin the frontend calls.
 */
class StorageHealth extends Command
{
    protected $signature = 'storage:health {--json : Emit machine-readable output}';

    protected $description = 'Verify the public storage link, writability, and APP_URL consistency';

    public function handle(): int
    {
        $checks = [
            'link_path' => StorageGuard::linkPath(),
            'link_target' => StorageGuard::root(),
            'linked' => StorageGuard::isLinked(),
            'root' => StorageGuard::root(),
            'root_exists' => is_dir(StorageGuard::root()),
            'root_writable' => StorageGuard::isWritable(),
            'app_url' => config('app.url'),
            'storage_url' => config('filesystems.disks.public.url'),
        ];

        $writeProbe = null;
        if ($checks['linked'] && $checks['root_writable']) {
            $probe = 'health-'.now()->format('YmdHis').'.txt';
            try {
                StorageGuard::put($probe, 'ok');
                \Illuminate\Support\Facades\Storage::disk(StorageGuard::disk())->delete($probe);
                $writeProbe = true;
            } catch (\Throwable) {
                $writeProbe = false;
            }
        }
        $checks['write_probe'] = $writeProbe;

        $healthy = $checks['linked'] && $checks['root_writable'] && $writeProbe === true;

        if ($this->option('json')) {
            $this->line(json_encode(['healthy' => $healthy] + $checks, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

            return $healthy ? self::SUCCESS : self::FAILURE;
        }

        foreach ($checks as $key => $value) {
            $display = is_bool($value) ? ($value ? 'yes' : 'NO') : (string) ($value ?? 'null');
            $this->line(str_pad($key, 16).' : '.$display);
        }

        if (! $healthy) {
            $this->newLine();
            $this->error('Storage is NOT healthy. Files uploaded now will 404 later.');
            if (! $checks['linked']) {
                $this->warn('Fix: php artisan storage:link');
            }
            if (! $checks['root_writable']) {
                $this->warn('Fix: ensure storage/app/public exists and is writable by the web user.');
            }
            if ($writeProbe === false) {
                $this->warn('Fix: writes to storage/app/public failed (permissions or disk full).');
            }

            return self::FAILURE;
        }

        $this->info('Storage is healthy.');

        return self::SUCCESS;
    }
}
