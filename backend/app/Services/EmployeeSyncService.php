<?php

namespace App\Services;

use App\Models\Employee;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class EmployeeSyncService
{
    /**
     * Employees grouped (or filtered) by sector, sourced LIVE from HRM.
     *
     * The local `employees` table is intentionally not used here: syncFromHrm()
     * never persists sectorId/sectorName (see mapHrmRow()), so this hits the
     * same HRM endpoint directly and keeps sector info in-memory only.
     *
     * @param  string|null  $sectorName  Optional exact sector name to filter to.
     * @return array{sectorName:string,sectorId:int|null,count:int,employees:array}[]
     */
    public function fetchGroupedBySector(?string $sectorName = null): array
    {
        $baseUrl = rtrim((string) config('services.hrm.base_url'), '/');
        $timeout = (int) config('services.hrm.timeout', 60);

        if ($baseUrl === '') {
            throw new RuntimeException('HRM_API_BASE_URL is not configured.');
        }

        $url = $baseUrl . '/api/get-all-employee-list';

        // Short cache so a page of grouped-by-sector requests doesn't
        // hammer HRM on every request (mirrors GlobalDataContext's
        // 5-minute caching convention on the frontend).
        $rows = [];
        try {
            $rows = Cache::remember('hrm_employee_list_raw', 300, function () use ($url, $timeout) {
                $response = Http::timeout($timeout)->acceptJson()->get($url);

                if (! $response->successful()) {
                    Log::warning('HRM employee fetch (by-sector) failed', [
                        'url' => $url,
                        'status' => $response->status(),
                        'body' => $response->body(),
                    ]);
                    throw new RuntimeException(
                        'HRM employee list request failed (HTTP ' . $response->status() . ').'
                    );
                }

                $data = $response->json('data');

                return is_array($data) ? $data : [];
            });
        } catch (\Throwable $e) {
            // HRM API is unreachable or returned an error — fall back to
            // cached data (stale but better than nothing), then to the local
            // employees table so the endpoint returns 200 instead of 502.
            Log::warning('HRM employee fetch failed, falling back', [
                'error' => $e->getMessage(),
            ]);

            $cached = Cache::get('hrm_employee_list_raw');
            if (is_array($cached) && ! empty($cached)) {
                $rows = $cached;
            } else {
                // Last resort: build from the local employees table so
                // the dropdown and sync endpoints still work offline.
                // employeeId must be the HRM ID (matching hrm_employee_id)
                // so the downstream join in this method resolves correctly.
                $rows = Employee::whereNull('deleted_at')
                    ->whereNotNull('hrm_employee_id')
                    ->select('id', 'emp_id', 'first_name', 'last_name', 'hrm_employee_id', 'status')
                    ->get()
                    ->map(function ($emp) {
                        return [
                            'employeeId' => $emp->hrm_employee_id,
                            'employeeName' => trim($emp->first_name . ' ' . $emp->last_name) .
                                ($emp->emp_id ? ' (' . $emp->emp_id . ')' : ''),
                            'employeeCode' => $emp->emp_id ?? '',
                            'sectorName' => null,
                            'sectorId' => null,
                            'status' => $emp->status ?? 'approved',
                        ];
                    })
                    ->toArray();
            }
        }

        $mapped = [];
        foreach ($rows as $item) {
            if (! is_array($item)) {
                continue;
            }

            // Extract and normalize status from HRM item
            $rawStatus = strtolower(trim((string) ($item['status'] ?? '')));
            
            // Check if status is approved/active
            if (! in_array($rawStatus, ['approved', 'active', '1'], true)) {
                continue; // Skip non-approved employees
            }

            $rawName = trim((string) ($item['employeeName'] ?? ''));
            $cleanName = trim(preg_replace('/\s*\([^)]*\)\s*$/', '', $rawName) ?? '');
            $employeeName = $cleanName !== '' ? $cleanName : $rawName;
            $empNo = trim((string) ($item['employeeCode'] ?? ''));
            $sector = trim((string) ($item['sectorName'] ?? '')) ?: 'Unassigned';

            $mapped[] = [
                'employeeId' => $item['employeeId'] ?? null,
                'employeeName' => $employeeName,
                'empNo' => $empNo,
                'sectorId' => $item['sectorId'] ?? null,
                'sectorName' => $sector,
                'status' => $item['status'] ?? null,
                'label' => "{$employeeName} - {$empNo} - {$sector}",
            ];
        }
        if ($sectorName !== null && $sectorName !== '') {
            $target = mb_strtolower($sectorName);
            $mapped = array_values(array_filter(
                $mapped,
                fn ($emp) => mb_strtolower($emp['sectorName']) === $target
            ));
        }

        // The HRM list carries the upstream employeeId, but SCM's material
        // issues, custody assignments and stock filters all reference the
        // local employees table. Join once so every consumer can choose the
        // right key without re-implementing the HRM→local translation.
        $hrmIds = array_filter(array_map('intval', array_column($mapped, 'employeeId')));
        $localByHrm = collect();
        if (! empty($hrmIds)) {
            $localByHrm = Employee::whereNull('deleted_at')
                ->whereIn('hrm_employee_id', $hrmIds)
                ->select('id', 'emp_id', 'hrm_employee_id')
                ->get()
                ->keyBy('hrm_employee_id');
        }

        $mapped = array_map(function (array $emp) use ($localByHrm): array {
            $hrmId = isset($emp['employeeId']) ? (int) $emp['employeeId'] : null;
            $local = $hrmId ? $localByHrm->get($hrmId) : null;

            $emp['id'] = $local?->id ?? null;
            $emp['hrmEmployeeId'] = $hrmId;
            $emp['emp_id'] = $local?->emp_id ?? $emp['empNo'] ?? null;

            return $emp;
        }, $mapped);

        $groups = [];
        foreach ($mapped as $emp) {
            $key = $emp['sectorName'];
            if (! isset($groups[$key])) {
                $groups[$key] = [
                    'sectorName' => $key,
                    'sectorId' => $emp['sectorId'],
                    'employees' => [],
                ];
            }
            $groups[$key]['employees'][] = $emp;
        }

        $result = array_values($groups);
        usort($result, fn ($a, $b) => strcmp($a['sectorName'], $b['sectorName']));

        foreach ($result as &$group) {
            $group['count'] = count($group['employees']);
        }

        return $result;
    }

    /**
     * Mirror SCM employees from HRM GET /api/get-all-employee-list.
     *
     * @return array{created:int,updated:int,deleted:int,total:int,message:string}
     */
    public function syncFromHrm(): array
    {
        $baseUrl = rtrim((string) config('services.hrm.base_url'), '/');
        $timeout = (int) config('services.hrm.timeout', 60);

        if ($baseUrl === '') {
            throw new RuntimeException('HRM_API_BASE_URL is not configured.');
        }

        $url = $baseUrl . '/api/get-all-employee-list';

        $rows = [];
        try {
            $response = Http::timeout($timeout)->acceptJson()->get($url);

            if (! $response->successful()) {
                Log::warning('HRM employee sync failed', [
                    'url' => $url,
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);
                throw new RuntimeException(
                    'HRM employee list request failed (HTTP ' . $response->status() . ').'
                );
            }

            $rows = $response->json('data');
            if (! is_array($rows)) {
                throw new RuntimeException('HRM employee list returned an invalid payload.');
            }
        } catch (\Throwable $e) {
            Log::warning('HRM employee sync failed, no changes made', [
                'error' => $e->getMessage(),
            ]);

            return [
                'created' => 0,
                'updated' => 0,
                'deleted' => 0,
                'total' => (int) Employee::whereNull('deleted_at')->count(),
                'message' => 'HRM API unreachable (' . $e->getMessage() . '). Sync skipped; existing local employee data retained.',
            ];
        }

        $created = 0;
        $updated = 0;
        $deleted = 0;
        $seenHrmIds = [];

        DB::transaction(function () use ($rows, &$created, &$updated, &$deleted, &$seenHrmIds) {
            foreach ($rows as $item) {
                if (! is_array($item)) {
                    continue;
                }

                $hrmId = $item['employeeId'] ?? null;
                if ($hrmId === null || $hrmId === '') {
                    continue;
                }
                $hrmId = (int) $hrmId;
                if ($hrmId <= 0) {
                    continue;
                }

                $seenHrmIds[] = $hrmId;
                $mapped = $this->mapHrmRow($item, $hrmId);

                /** @var Employee|null $employee */
                $employee = Employee::withTrashed()
                    ->where('hrm_employee_id', $hrmId)
                    ->first();

                if ($employee) {
                    if ($employee->trashed()) {
                        $employee->restore();
                    }
                    $payload = $this->safePhonePayload($mapped, $employee->id);
                    $employee->fill($payload);
                    if ($employee->isDirty()) {
                        $employee->save();
                        $updated++;
                    }
                } else {
                    $payload = $this->safePhonePayload($mapped, null);
                    Employee::create($payload);
                    $created++;
                }
            }

            $seenHrmIds = array_values(array_unique($seenHrmIds));

            // Soft-delete anyone not in the latest HRM export (true mirror).
            $deleteQuery = Employee::query();
            if (count($seenHrmIds) > 0) {
                $deleteQuery->where(function ($q) use ($seenHrmIds) {
                    $q->whereNull('hrm_employee_id')
                        ->orWhereNotIn('hrm_employee_id', $seenHrmIds);
                });
            }

            $deleted = (int) $deleteQuery->delete();
        });

        $total = count($seenHrmIds);

        return [
            'created' => $created,
            'updated' => $updated,
            'deleted' => $deleted,
            'total' => $total,
            'message' => "Employee sync complete. Total from HRM: {$total}; created: {$created}; updated: {$updated}; removed: {$deleted}.",
        ];
    }

    /**
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>
     */
    private function mapHrmRow(array $item, int $hrmId): array
    {
        $rawName = trim((string) ($item['employeeName'] ?? ''));
        $code = trim((string) ($item['employeeCode'] ?? ''));
        $empId = $code !== ''
            ? $code
            : ($this->parseEmpId($rawName) ?: ('hrm-' . $hrmId));

        $firstFromApi = trim((string) ($item['firstName'] ?? ''));
        $lastFromApi = trim((string) ($item['lastName'] ?? ''));
        if ($firstFromApi !== '' || $lastFromApi !== '') {
            $firstName = $firstFromApi !== '' ? $firstFromApi : 'Unknown';
            $lastName = $lastFromApi;
        } else {
            [$firstName, $lastName] = $this->splitName($rawName);
        }

        $hrmStatus = strtolower((string) ($item['status'] ?? ''));
        $status = in_array($hrmStatus, ['approved', 'active', '1'], true)
            ? 'approved'
            : 'inactive';

        $doj = null;
        $jDate = $item['jDate'] ?? null;
        if ($jDate && strtotime((string) $jDate) !== false) {
            $doj = date('Y-m-d', strtotime((string) $jDate));
        }

        $phone = $item['employeePhone'] ?? $item['employeephone'] ?? null;

        return [
            'hrm_employee_id' => $hrmId,
            'emp_id' => $empId,
            'first_name' => $firstName,
            'last_name' => $lastName,
            'phone_number' => $phone,
            'doj' => $doj,
            'status' => $status,
        ];
    }

    private function parseEmpId(string $employeeName): ?string
    {
        if (preg_match('/\(([^)]+)\)\s*$/', $employeeName, $m)) {
            return trim($m[1]);
        }

        return null;
    }

    /**
     * @return array{0:string,1:string}
     */
    private function splitName(string $employeeName): array
    {
        $withoutParen = trim(preg_replace('/\s*\([^)]*\)\s*$/', '', $employeeName) ?? '');
        if ($withoutParen === '') {
            return ['Unknown', ''];
        }

        $parts = preg_split('/\s+/', $withoutParen) ?: [];
        $first = array_shift($parts) ?: 'Unknown';
        $last = implode(' ', $parts);

        return [$first, $last];
    }

    /**
     * Avoid unique phone collisions with other employees.
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function safePhonePayload(array $payload, ?int $ignoreEmployeeId): array
    {
        $phone = $payload['phone_number'] ?? null;
        if ($phone === null || $phone === '') {
            $payload['phone_number'] = null;

            return $payload;
        }

        $query = Employee::withTrashed()->where('phone_number', $phone);
        if ($ignoreEmployeeId) {
            $query->where('id', '!=', $ignoreEmployeeId);
        }

        if ($query->exists()) {
            $payload['phone_number'] = null;
        }

        return $payload;
    }
}