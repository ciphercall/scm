<?php

namespace App\Services;

use App\Models\Sms;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class AddSmsService
{
    /**
     * @return array{success: bool, mode: string, response: mixed}
     */
    public function sendCustomSms($phone, $message): array
    {
        $sms = Sms::where('status', 'active')->first();

        if (!$sms) {
            throw new \Exception('No SMS gateway configured.');
        }

        $cleanPhone = $this->cleanPhoneNumber($phone);

        // Global test/demo switch — no DB column needed. Controlled entirely
        // via .env, applies to whichever gateway row is currently active.
        if (!$this->isLiveMode()) {
            Log::info('[SMS:test-mode] Would send SMS', [
                'gateway' => $sms->gatewayName,
                'to' => $cleanPhone,
                'message' => $message,
            ]);

            return [
                'success' => true,
                'mode' => 'test',
                'response' => 'Logged only (SMS_MODE=test) — see storage/logs/laravel.log',
            ];
        }

        $baseUrl = trim($sms->url);

        $params = [
            'api_key'  => $sms->apiKey,
            'type'     => $sms->type ?? 'text',
            'contacts' => $cleanPhone,
            'senderid' => $sms->nmSenderId,
            'msg'      => $message,
        ];

        $response = Http::get($baseUrl, $params);

        if ($response->failed()) {
            Log::warning('[SMS:live] Send failed', ['to' => $cleanPhone, 'body' => $response->body()]);
            throw new \Exception('SMS failed: ' . $response->body());
        }

        return [
            'success' => true,
            'mode' => 'live',
            'response' => $response->body(),
        ];
    }

    private function isLiveMode(): bool
    {
        return strtolower((string) env('SMS_MODE', 'test')) === 'live';
    }

    private function cleanPhoneNumber(string $rawPhone): string
    {
        // Remove all non-numeric characters
        $cleaned = preg_replace('/[^0-9]/', '', $rawPhone);

        // Validate length
        if (strlen($cleaned) === 11 && str_starts_with($cleaned, '01')) {
            return '88' . $cleaned; // Add Bangladesh country code
        }

        if (strlen($cleaned) === 13 && str_starts_with($cleaned, '8801')) {
            return $cleaned; // Already in correct format
        }

        throw new \Exception("Invalid phone number: $rawPhone");
    }
}