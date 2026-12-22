<?php

namespace App\Http\Controllers\Api;

use App\Contracts\PaymentGateway;
use App\Http\Controllers\Controller;
use App\Http\Requests\StorePaymentRequest;
use App\Http\Resources\PaymentResource;
use App\Models\Payment;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class PaymentController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        $query = Payment::query();

        if ($role === 'student') {
            $query->where('student_id', $userId);
        } elseif ($request->filled('student_id') && ctype_digit((string) $request->query('student_id'))) {
            $query->where('student_id', (int) $request->query('student_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }

        $payments = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        return PaymentResource::collection($payments);
    }

    public function summary(Request $request, PaymentGateway $gateway): JsonResponse
    {
        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        $baseQuery = Payment::query();

        if ($role === 'student') {
            $baseQuery->where('student_id', $userId);
        }

        $completedRows = (clone $baseQuery)
            ->where('status', 'completed')
            ->selectRaw('currency, SUM(amount) as total_amount, COUNT(*) as total_count')
            ->groupBy('currency')
            ->get();

        $totalsByCurrency = [];
        $completedCount = 0;

        foreach ($completedRows as $row) {
            $totalsByCurrency[$row->currency] = round((float) $row->total_amount, 2);
            $completedCount += (int) $row->total_count;
        }

        $pendingCount = (clone $baseQuery)->where('status', 'pending')->count();
        $totalRecords = (clone $baseQuery)->count();

        return response()->json([
            'total_paid' => $totalsByCurrency['ETB'] ?? 0.0,
            'currency' => 'ETB',
            'totals_by_currency' => (object) $totalsByCurrency,
            'payment_count' => $completedCount,
            'pending_count' => $pendingCount,
            'total_records' => $totalRecords,
            'provider' => $gateway->id(),
            'provider_label' => $gateway->label(),
        ]);
    }

    public function show(Request $request, Payment $payment): PaymentResource|JsonResponse
    {
        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        if ($role === 'student' && $payment->student_id !== $userId) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        return new PaymentResource($payment);
    }

    public function store(StorePaymentRequest $request, PaymentGateway $gateway): JsonResponse
    {
        $authUser = $request->attributes->get('authUser');
        $studentId = (int) data_get($authUser, 'id', 0);
        $validated = $request->validated();
        $currency = (string) ($validated['currency'] ?? 'ETB');
        $amount = round((float) $validated['amount'], 2);

        try {
            $result = $gateway->charge([
                'student_id' => $studentId,
                'student_email' => is_string(data_get($authUser, 'email')) ? data_get($authUser, 'email') : null,
                'student_name' => is_string(data_get($authUser, 'name')) ? data_get($authUser, 'name') : null,
                'course_id' => isset($validated['course_id']) ? (int) $validated['course_id'] : null,
                'amount' => $amount,
                'currency' => $currency,
                'description' => (string) $validated['description'],
            ]);
        } catch (RuntimeException $exception) {
            return response()->json(['message' => $exception->getMessage()], 502);
        }

        $payment = Payment::query()->create([
            'student_id' => $studentId,
            'course_id' => $validated['course_id'] ?? null,
            'course_code' => $validated['course_code'] ?? null,
            'course_title' => $validated['course_title'] ?? null,
            'semester' => $validated['semester'] ?? null,
            'description' => $validated['description'],
            'amount' => $amount,
            'currency' => $currency,
            'provider' => $result['provider'],
            'reference' => $result['reference'],
            'status' => $result['status'],
            'checkout_url' => $result['checkout_url'],
            'paid_at' => $result['paid_at'],
        ]);

        if ($payment->status === 'completed') {
            $this->notifyStudent($payment);
        }

        return (new PaymentResource($payment))
            ->response()
            ->setStatusCode(201);
    }

    private function notifyStudent(Payment $payment): void
    {
        $url = config('services.notification.url');

        try {
            Http::connectTimeout(3)
                ->timeout(5)
                ->post(rtrim(is_string($url) ? $url : '', '/').'/api/notify', [
                    'type' => 'payment_completed',
                    'recipient_id' => $payment->student_id,
                    'course_id' => $payment->course_id,
                    'course_code' => $payment->course_code,
                    'reference' => $payment->reference,
                    'amount' => (float) $payment->amount,
                    'currency' => $payment->currency,
                    'message' => sprintf(
                        'Payment of %s %s for %s completed (Ref: %s).',
                        number_format((float) $payment->amount, 2),
                        $payment->currency,
                        $payment->description,
                        $payment->reference,
                    ),
                ]);
        } catch (ConnectionException) {
        }
    }
}
