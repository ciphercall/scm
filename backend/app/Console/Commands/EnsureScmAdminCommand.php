<?php

namespace App\Console\Commands;

use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RbacBootstrapSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

class EnsureScmAdminCommand extends Command
{
    protected $signature = 'scm:ensure-admin {--force-password : Reset password to deployment default}';

    protected $description = 'Ensure default SCM super admin exists with Super Admin role';

    public function handle(): int
    {
        $email = 'superadmin@gmail.com';
        $password = '12345678';

        $this->callSilent('db:seed', ['--class' => PermissionSeeder::class, '--force' => true]);
        $this->callSilent('db:seed', ['--class' => RbacBootstrapSeeder::class, '--force' => true]);

        $superAdminRole = Role::query()->firstOrCreate([
            'roleName' => 'Super Admin',
        ]);

        $user = User::query()->where('email', $email)->first();
        if (! $user) {
            $user = User::query()->create([
                'name' => 'Super Admin',
                'username' => 'superadmin',
                'email' => $email,
                'password' => Hash::make($password),
                'status' => 1,
                'isBanned' => 0,
                'isSuperAdmin' => '1',
                'isAdmin' => '1',
                'email_verified_at' => now(),
            ]);
        } else {
            $updates = [
                'status' => 1,
                'isBanned' => 0,
                'isSuperAdmin' => '1',
                'isAdmin' => '1',
            ];
            if ($this->option('force-password')) {
                $updates['password'] = Hash::make($password);
            }
            $user->forceFill($updates)->save();
        }

        $user->roles2()->syncWithoutDetaching([$superAdminRole->id]);

        $this->line("SCM admin ensured: {$email}");

        return self::SUCCESS;
    }
}
