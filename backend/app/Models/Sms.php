<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Sms extends Model
{
    protected $fillable = [
        'apiKey',
        'gatewayName',
        'mSenderId',
        'nmSenderId',
        'language',
        'type',
        'url',
        'headerTxtEn',
        'headerTxtBn',
        'footerTxtEn',
        'footerTxtBn',
        'status',
    ];
}