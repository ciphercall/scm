<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\SmsRequest;
use App\Http\Resources\SmsResource;
use App\Models\Sms;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SmsController extends Controller
{

    public function index()
    {

        return SmsResource::collection(Sms::latest()->get());
    //     $sms = Sms::latest()->get();
    //     $smslast = SmsResource::collection($sms);

    //    return response()->json([
    //        'message' => 'Successful',
    //        'data' => $smslast
    //    ],200);
    }


    public function store(SmsRequest $request)
{
    $data = $request->validated();

    $sms = \DB::transaction(function () use ($data) {
        // Only one gateway can be "active" at a time — AddSmsService picks
        // whichever row has status = active with Sms::where('status','active')->first()
        if (($data['status'] ?? null) === 'active') {
            Sms::where('status', 'active')->update(['status' => 'inactive']);
        }

        return Sms::create($data);
    });

    return new SmsResource($sms);
}

    public function show(string $id)
    {
        //
    }


    public function update(Request $request, string $id)
    {
        //
    }


    public function destroy(string $id)
    {
        //
    }
}
