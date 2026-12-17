<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        try {
            $limit = min((int) $request->input('limit', 50), 500);
            $notifications = Notification::with(['company', 'createdBy', 'user'])->latest()->paginate($limit);
            return response()->json([
                'data' => $notifications->items(),
                'meta' => [
                    'current_page' => $notifications->currentPage(),
                    'last_page'    => $notifications->lastPage(),
                    'per_page'     => $notifications->perPage(),
                    'total'        => $notifications->total(),
                ],
            ], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve notifications');
        }
    }

    public function show($id)
    {
        try {
            $notification = Notification::with(['company', 'createdBy', 'user'])->find($id);
            if (!$notification) {
                return \App\Support\ApiError::notFound('Notification not found');
            }
            return response()->json(['data' => $notification], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve notification');
        }
    }

   public function store(Request $request)
{
    $validatedData = $request->validate([
        'companyId' => 'required|exists:companies,id', 
        'userId'    => 'required|exists:users,id',    
        'type'      => 'required|string',
        'message'   => 'nullable|string',
        'crBy'      => 'required|exists:users,id',
    ]);

    try {
        $notification = Notification::create($validatedData);
        return response()->json(['data' => $notification], 201);
    } catch (\Exception $e) {
        \Log::error($e->getMessage()); 
        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to create notification');
    }
}

    public function update(Request $request, $id)
    {
       $validatedData = $request->validate([
        'companyId' => 'required|exists:companies,id', 
        'userId'    => 'required|exists:users,id',    
        'type'      => 'required|string',
        'message'   => 'nullable|string',
        'crBy'      => 'required|exists:users,id',
    ]);

        try {
            $notification = Notification::find($id);
            if (!$notification) {
                return \App\Support\ApiError::notFound('Notification not found');
            }
            $notification->update($validatedData);
            return response()->json(['data' => $notification], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to update notification');
        }
    }

    public function destroy($id)
    {
        try {
            $notification = Notification::find($id);
            if (!$notification) {
                return \App\Support\ApiError::notFound('Notification not found');
            }
            $notification->delete();
            return response()->json(['message' => 'Notification deleted successfully'], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to delete notification');
        }
    }

    public function markAsRead($id)
    {
        try {
            $notification = Notification::find($id);
            if (!$notification) {
                return \App\Support\ApiError::notFound('Notification not found');
            }
            $notification->update(['is_read' => true]);
            return response()->json(['message' => 'Notification marked as read'], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to mark notification as read');
        }
    }

    public function getUnreadNotifications()
    {
        try {
            $notifications = Notification::with(['company', 'createdBy', 'user'])
                ->where('is_read', false)
                ->get();
            return response()->json(['data' => $notifications], 200);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'Failed to retrieve unread notifications');
        }
    }
}
