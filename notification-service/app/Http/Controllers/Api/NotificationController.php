<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreNotificationRequest;
use App\Http\Resources\NotificationResource;
use App\Mail\PortalNotificationMail;
use App\Models\Notification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Throwable;

class NotificationController extends Controller
{
    private const DEFAULT_TITLES = [
        'course_enrolled' => 'Course Enrollment Confirmed',
        'grade_posted' => 'New Grade Posted',
        'grade_updated' => 'Grade Updated',
        'payment_completed' => 'Payment Completed',
    ];

    public function notify(StoreNotificationRequest $request): JsonResponse
    {
        $configuredKey = (string) config('services.notification.api_key', '');

        if ($configuredKey !== '') {
            $providedKey = (string) $request->header('X-Notification-Key', '');

            if (! hash_equals($configuredKey, $providedKey)) {
                return response()->json(['message' => 'Unauthorized notification source.'], 401);
            }
        }

        $validated = $request->validated();
        $type = (string) $validated['type'];
        $title = isset($validated['title']) && trim((string) $validated['title']) !== ''
            ? trim((string) $validated['title'])
            : (self::DEFAULT_TITLES[$type] ?? Str::headline($type));

        $notification = Notification::query()->create([
            'type' => $type,
            'recipient_id' => $validated['recipient_id'] ?? null,
            'recipient_email' => $validated['recipient_email'] ?? null,
            'title' => $title,
            'message' => (string) $validated['message'],
            'course_id' => $validated['course_id'] ?? null,
            'course_code' => $validated['course_code'] ?? null,
            'reference' => $validated['reference'] ?? null,
            'amount' => $validated['amount'] ?? null,
            'currency' => isset($validated['currency']) ? strtoupper((string) $validated['currency']) : null,
            'metadata' => $validated['metadata'] ?? null,
            'channel' => 'in_app',
            'email_sent' => false,
            'email_error' => null,
        ]);

        $shouldSendEmail = ! empty($notification->recipient_email)
            && ($validated['send_email'] ?? true) !== false;

        if ($shouldSendEmail) {
            try {
                Mail::to($notification->recipient_email)->send(new PortalNotificationMail($notification));

                $notification->forceFill([
                    'channel' => 'in_app+email',
                    'email_sent' => true,
                    'email_error' => null,
                ])->save();
            } catch (Throwable $exception) {
                Log::warning('Failed to send notification email.', [
                    'notification_id' => $notification->id,
                    'recipient_email' => $notification->recipient_email,
                    'error' => $exception->getMessage(),
                ]);

                $notification->forceFill([
                    'email_sent' => false,
                    'email_error' => Str::limit($exception->getMessage(), 500, ''),
                ])->save();
            }
        }

        return (new NotificationResource($notification->refresh()))
            ->response()
            ->setStatusCode(202);
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        $query = Notification::query();

        if ($role !== 'admin') {
            $query->where('recipient_id', $userId);
        } elseif ($request->filled('recipient_id') && ctype_digit((string) $request->query('recipient_id'))) {
            $query->where('recipient_id', (int) $request->query('recipient_id'));
        }

        if ($request->filled('type')) {
            $query->where('type', (string) $request->query('type'));
        }

        if ($request->boolean('unread')) {
            $query->whereNull('read_at');
        }

        $notifications = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        return NotificationResource::collection($notifications);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        $query = Notification::query()->whereNull('read_at');

        if ($role !== 'admin') {
            $query->where('recipient_id', $userId);
        }

        return response()->json([
            'unread_count' => $query->count(),
        ]);
    }

    public function markRead(Request $request, Notification $notification): NotificationResource|JsonResponse
    {
        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        if ($role !== 'admin' && (int) $notification->recipient_id !== $userId) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        if ($notification->read_at === null) {
            $notification->forceFill(['read_at' => now()])->save();
        }

        return new NotificationResource($notification->refresh());
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        $query = Notification::query()->whereNull('read_at');

        if ($role !== 'admin') {
            $query->where('recipient_id', $userId);
        }

        $count = $query->update(['read_at' => now()]);

        return response()->json([
            'marked_read' => $count,
        ]);
    }
}
