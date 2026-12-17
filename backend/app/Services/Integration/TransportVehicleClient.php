<?php

namespace App\Services\Integration;

use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class TransportVehicleClient
{
    public function baseUrl(): string
    {
        return rtrim((string) config('services.transport.base_url', ''), '/');
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getActiveList(): array
    {
        $payload = $this->getJson('/api/get-vehicle-active-list');
        $rows = $payload['data'] ?? [];

        if (!is_array($rows)) {
            return [];
        }

        return array_values(array_filter($rows, 'is_array'));
    }

    /**
     * @return array<string, mixed>
     */
    public function getMaintenanceHistory(int $externalVehicleId): array
    {
        return $this->getJson('/api/get-vehicle-m-history/' . $externalVehicleId);
    }

    /**
     * Transport "driver list" — the same endpoint the SCM SPA uses for both
     * the Driver and Mechanic pickers. Rows carry `employeeId` (HRM id) and
     * `employeeName`.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getDriverList(): array
    {
        $payload = $this->getJson('/api/get-driver-list');
        $rows = $payload['data'] ?? [];

        if (!is_array($rows)) {
            return [];
        }

        return array_values(array_filter($rows, 'is_array'));
    }

    /**
     * @return array<string, mixed>
     */
    private function getJson(string $path): array
    {
        $base = $this->baseUrl();
        if ($base === '') {
            throw ValidationException::withMessages([
                'transport' => ['TRANSPORT_API_BASE_URL is not configured.'],
            ]);
        }

        try {
            $response = Http::timeout((int) config('services.transport.timeout', 20))
                ->acceptJson()
                ->get($base . $path)
                ->throw();
        } catch (RequestException $exception) {
            throw ValidationException::withMessages([
                'transport' => ['Transport API request failed: ' . $exception->getMessage()],
            ]);
        } catch (RuntimeException $exception) {
            throw ValidationException::withMessages([
                'transport' => ['Transport API request failed: ' . $exception->getMessage()],
            ]);
        }

        $payload = $response->json();
        if (!is_array($payload)) {
            throw ValidationException::withMessages([
                'transport' => ['Transport API returned an invalid response.'],
            ]);
        }

        if (($payload['success'] ?? true) === false) {
            throw ValidationException::withMessages([
                'transport' => [$payload['message'] ?? 'Transport API reported failure.'],
            ]);
        }

        return $payload;
    }
}
