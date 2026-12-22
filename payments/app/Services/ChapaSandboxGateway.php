<?php

namespace App\Services;

use App\Contracts\PaymentGateway;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

class ChapaSandboxGateway implements PaymentGateway
{
    public function __construct(
        private readonly string $secretKey,
        private readonly string $baseUrl = 'https://api.chapa.co/v1',
    ) {}

    public function id(): string
    {
        return 'chapa_sandbox';
    }

    public function label(): string
    {
        return 'Chapa (test mode)';
    }

    public function charge(array $payload): array
    {
        if ($this->secretKey === '') {
            throw new RuntimeException('CHAPA_SECRET_KEY is not configured for the Chapa sandbox driver.');
        }

        $txRef = sprintf('CHAPA-%d-%d-%s', $payload['student_id'], time(), Str::upper(Str::random(6)));
        $fullName = trim((string) ($payload['student_name'] ?? 'Student'));
        $nameParts = preg_split('/\s+/', $fullName, 2) ?: ['Student'];

        try {
            $response = Http::connectTimeout(5)
                ->timeout(10)
                ->withToken($this->secretKey)
                ->post(rtrim($this->baseUrl, '/').'/transaction/initialize', [
                    'amount' => number_format($payload['amount'], 2, '.', ''),
                    'currency' => $payload['currency'],
                    'email' => $payload['student_email'] ?: 'student@example.com',
                    'first_name' => $nameParts[0] ?: 'Student',
                    'last_name' => $nameParts[1] ?? 'Portal',
                    'tx_ref' => $txRef,
                    'customization' => [
                        'title' => 'University Portal Fee',
                        'description' => Str::limit($payload['description'], 80, ''),
                    ],
                ]);
        } catch (ConnectionException $exception) {
            throw new RuntimeException('Chapa sandbox gateway is unreachable.', 0, $exception);
        }

        if (! $response->successful() || $response->json('status') !== 'success') {
            $message = (string) ($response->json('message') ?? 'Chapa sandbox rejected the payment.');
            throw new RuntimeException($message);
        }

        return [
            'provider' => $this->id(),
            'reference' => $txRef,
            'status' => 'pending',
            'paid_at' => null,
            'checkout_url' => $response->json('data.checkout_url'),
        ];
    }
}
