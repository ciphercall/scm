<?php

namespace App\Traits;

use Illuminate\Support\Facades\Http;

trait SendsSMS
{
    protected $smsApiUrl = 'https://webhook.site/bb18d8de-20c3-4bae-b95b-efe6d8b559ed?api_key=cc0162a6-0678-4d99-a501-777af0a098e7&type=text&contacts=8801628197406&senderid=Kamrul&msg=This%2Bis%2Ba%2Btest%2BSMS.&label=transactional';
    protected $smsApiKey = 'demo-testing-key'; 

    public function sendSms($number, $message, $senderId, $type = 'text', $label = 'transactional')
    {
        try {
            $response = Http::get($this->smsApiUrl, [
                'api_key' => $this->smsApiKey,
                'type' => $type,
                'contacts' => $number,
                'senderid' => $senderId,
                'msg' => urlencode($message),
                'label' => $label,
            ]);

            if ($response->successful()) {
                return $response->json();
            }

            return ['error' => $response->body()];
        } catch (\Exception $e) {
            return ['error' => $e->getMessage()];
        }
    }

    public function checkSmsBalance()
    {
        try {
            $response = Http::get($this->smsApiUrl, [
                'api_key' => $this->smsApiKey,
                'type' => 'balance',
            ]);

            if ($response->successful()) {
                return $response->json();
            }

            return ['error' => $response->body()];
        } catch (\Exception $e) {
            return ['error' => $e->getMessage()];
        }
    }
}
