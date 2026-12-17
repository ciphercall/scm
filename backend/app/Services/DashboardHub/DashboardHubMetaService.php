<?php

namespace App\Services\DashboardHub;

use Carbon\Carbon;
use Illuminate\Contracts\Auth\Authenticatable;

class DashboardHubMetaService
{
  /**
   * @return array<string,mixed>
   */
  public function buildMeta(?Authenticatable $user): array
  {
    $granted = $this->resolveEffectivePermissions($user);
    $tabs = [];
    $tabConfig = config('dashboard_hub.tabs', []);

    foreach ($tabConfig as $tabKey => $tab) {
      if (!$this->canAccessTab($tabKey, $tab, $granted, $user)) {
        continue;
      }

      $sections = [];
      foreach ($tab['sections'] ?? [] as $sectionKey => $section) {
        $permission = $section['permission'] ?? "dashboard_hub.section.{$tabKey}.{$sectionKey}";
        if (!$this->hasPermission($granted, $permission, $user)) {
          continue;
        }

        $sections[] = [
          'key' => $sectionKey,
          'permission' => $permission,
          'cacheTtl' => (int) ($section['cache_ttl'] ?? config('dashboard_hub.cache_ttl_default', 60)),
        ];
      }

      if ($sections === []) {
        continue;
      }

      $tabs[] = [
        'key' => $tabKey,
        'label' => $tab['label'] ?? ucfirst($tabKey),
        'icon' => $tab['icon'] ?? null,
        'tabPermission' => $tab['tab_permission'] ?? "dashboard_hub.tab.{$tabKey}",
        'sections' => $sections,
      ];
    }

    $today = Carbon::today();

    return [
      'tabs' => $tabs,
      'presets' => config('dashboard_hub.date_presets', []),
      'defaultRange' => [
        'start_date' => $today->copy()->subDays(29)->toDateString(),
        'end_date' => $today->toDateString(),
      ],
      'legacyPermissionMap' => config('dashboard_hub.legacy_permission_map', []),
    ];
  }

  /**
   * @return list<string>
   */
  private function resolveEffectivePermissions(?Authenticatable $user): array
  {
    if (!$user) {
      return [];
    }

    if ((bool) ($user->isSuperAdmin ?? false)) {
      return ['*'];
    }

    $granted = method_exists($user, 'rolePermissionNames')
      ? $user->rolePermissionNames()
      : [];

    foreach (config('dashboard_hub.legacy_permission_map', []) as $legacy => $map) {
      if (!in_array($legacy, $granted, true)) {
        continue;
      }

      foreach ($map['tabs'] ?? [] as $tab) {
        $granted[] = "dashboard_hub.tab.{$tab}";
      }

      foreach ($map['sections'] ?? [] as $section) {
        [$tab, $sectionKey] = array_pad(explode('.', $section, 2), 2, null);
        if ($tab && $sectionKey) {
          $granted[] = "dashboard_hub.section.{$tab}.{$sectionKey}";
        }
      }
    }

    if (in_array('scm_dashboard.read', $granted, true) || in_array('dashboard_hub.read', $granted, true)) {
      $granted[] = 'dashboard_hub.read';
    }

    return array_values(array_unique($granted));
  }

  /**
   * @param  array<string,mixed>  $tab
   * @param  list<string>  $granted
   */
  private function canAccessTab(string $tabKey, array $tab, array $granted, ?Authenticatable $user): bool
  {
    if ($this->hasPermission($granted, 'dashboard_hub.read', $user) === false
      && !$this->hasLegacyTabAccess($tabKey, $granted)) {
      return false;
    }

    $tabPermission = $tab['tab_permission'] ?? "dashboard_hub.tab.{$tabKey}";
    if ($this->hasPermission($granted, $tabPermission, $user)) {
      return true;
    }

    $gatePermissions = $tab['tab_gate_permissions'] ?? [];
    foreach ($gatePermissions as $legacyPermission) {
      if ($this->hasPermission($granted, $legacyPermission, $user)) {
        return true;
      }
    }

    return $this->hasLegacyTabAccess($tabKey, $granted);
  }

  /**
   * @param  list<string>  $granted
   */
  private function hasLegacyTabAccess(string $tabKey, array $granted): bool
  {
    foreach (config('dashboard_hub.legacy_permission_map', []) as $legacy => $map) {
      if (!in_array($legacy, $granted, true)) {
        continue;
      }

      if (in_array($tabKey, $map['tabs'] ?? [], true)) {
        return true;
      }
    }

    return false;
  }

  /**
   * @param  list<string>  $granted
   */
  private function hasPermission(array $granted, string $permission, ?Authenticatable $user): bool
  {
    if ($user && (bool) ($user->isSuperAdmin ?? false)) {
      return true;
    }

    if (in_array('*', $granted, true)) {
      return true;
    }

    return in_array($permission, $granted, true);
  }
}
