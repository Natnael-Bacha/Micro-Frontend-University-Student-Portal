<?php

namespace App\Services;

use App\Contracts\PaymentGateway;
use Carbon\CarbonImmutable;
use Illuminate\Support\Str;

class SandboxPaymentGateway implements PaymentGateway
{
    public function id(): string
    {
        return 'sandbox';
    }

    public function label(): string
    {
        return 'Sandbox payment';
    }

    public function charge(array $payload): array
    {
        $suffix = Str::upper(Str::random(6));
        $scope = $payload['course_id'] ?? 'FEE';
        $reference = sprintf('SBX-%s-%d-%s', $scope, time(), $suffix);

        return [
            'provider' => $this->id(),
            'reference' => $reference,
            'status' => 'completed',
            'paid_at' => CarbonImmutable::now(),
            'checkout_url' => null,
        ];
    }
}
