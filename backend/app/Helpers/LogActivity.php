<?php

namespace App\Helpers;
use Illuminate\Support\Facades\Request;
use App\Models\LogActivity as LogActivityModel;


class LogActivity
{


    public static function addToLog($subject)
    {
        $log = [];
        $log['subject'] = $subject;
        $log['url'] = Request::fullUrl();
        $log['method'] = Request::method();
        $log['ip'] = Request::ip();
        $log['agent'] = Request::header('user-agent');
        // user_id is nullable integer in DB; keep it null when unauthenticated.
        $log['user_id'] = auth()->id();

        // Never let logging break the primary request flow.
        try {
            LogActivityModel::create($log);
        } catch (\Throwable $e) {
            // Intentionally swallow logging failures.
        }
    }


    public static function logActivityLists()
    {
        return LogActivityModel::latest()->get();
    }


}
