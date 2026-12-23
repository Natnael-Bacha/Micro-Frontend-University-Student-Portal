<?php

namespace Database\Factories;

use App\Models\Notification;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Notification>
 */
class NotificationFactory extends Factory
{
    public function definition(): array
    {
        return [
            'type' => fake()->randomElement(['course_enrolled', 'grade_posted', 'payment_completed']),
            'recipient_id' => fake()->numberBetween(1, 1000),
            'recipient_email' => fake()->safeEmail(),
            'title' => fake()->sentence(4),
            'message' => fake()->sentence(10),
            'course_id' => fake()->numberBetween(1, 200),
            'course_code' => fake()->randomElement(['CS101', 'SWEG5107', 'SE202']),
            'reference' => null,
            'amount' => null,
            'currency' => null,
            'metadata' => null,
            'channel' => 'in_app',
            'email_sent' => false,
            'email_error' => null,
            'read_at' => null,
        ];
    }
}
