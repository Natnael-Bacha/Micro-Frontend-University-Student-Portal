<?php

namespace Database\Factories;

use App\Models\Payment;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Payment>
 */
class PaymentFactory extends Factory
{
    public function definition(): array
    {
        $code = fake()->randomElement(['CS101', 'SE202', 'SWEG5107', 'DB301']);

        return [
            'student_id' => fake()->numberBetween(1, 1000),
            'course_id' => fake()->numberBetween(1, 200),
            'course_code' => $code,
            'course_title' => fake()->words(3, true),
            'semester' => '2026-1',
            'description' => $code.' tuition fee',
            'amount' => fake()->randomElement([1500.00, 2000.00, 2500.00]),
            'currency' => 'ETB',
            'provider' => 'sandbox',
            'reference' => 'SBX-'.fake()->numberBetween(1, 999).'-'.Str::upper(Str::random(6)),
            'status' => 'completed',
            'checkout_url' => null,
            'paid_at' => now(),
        ];
    }
}
