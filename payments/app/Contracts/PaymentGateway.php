<?php

namespace App\Contracts;

use Carbon\CarbonImmutable;

interface PaymentGateway
{
    public function id(): string;

    public function label(): string;

    /**
     * @param  array{
     *     student_id: int,
     *     student_email: string|null,
     *     student_name: string|null,
     *     course_id: int|null,
     *     amount: float,
     *     currency: string,
     *     description: string
     * }  $payload
     * @return array{
     *     provider: string,
     *     reference: string,
     *     status: string,
     *     paid_at: CarbonImmutable|null,
     *     checkout_url: string|null
     * }
     */
    public function charge(array $payload): array;
}
