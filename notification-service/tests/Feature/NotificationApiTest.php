<?php

namespace Tests\Feature;

use App\Mail\PortalNotificationMail;
use App\Models\Notification;
use Illuminate\Http\Client\Response;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Tests\TestCase;

class NotificationApiTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_course_enrollment_event_is_logged_in_app_without_email(): void
    {
        Mail::fake();

        $this->postJson('/api/notify', [
            'type' => 'course_enrolled',
            'recipient_id' => 42,
            'course_id' => 7,
            'course_code' => 'SWEG5107',
            'message' => 'You enrolled in Software Component Design.',
        ])->assertStatus(202)
            ->assertJsonPath('type', 'course_enrolled')
            ->assertJsonPath('title', 'Course Enrollment Confirmed')
            ->assertJsonPath('recipient_id', 42)
            ->assertJsonPath('course_code', 'SWEG5107')
            ->assertJsonPath('channel', 'in_app')
            ->assertJsonPath('email_sent', false);

        $this->assertDatabaseHas('notifications', [
            'type' => 'course_enrolled',
            'recipient_id' => 42,
            'course_code' => 'SWEG5107',
            'channel' => 'in_app',
        ]);

        Mail::assertNothingSent();
    }

    public function test_payment_completed_event_stores_reference_and_amount(): void
    {
        Mail::fake();

        $this->postJson('/api/notify', [
            'type' => 'payment_completed',
            'recipient_id' => 42,
            'course_id' => 7,
            'course_code' => 'SWEG5107',
            'reference' => 'SBX-7-1760000000-ABC123',
            'amount' => 1500,
            'currency' => 'etb',
            'message' => 'Payment of 1,500.00 ETB completed.',
        ])->assertStatus(202)
            ->assertJsonPath('type', 'payment_completed')
            ->assertJsonPath('reference', 'SBX-7-1760000000-ABC123')
            ->assertJsonPath('amount', 1500)
            ->assertJsonPath('currency', 'ETB');
    }

    public function test_notify_sends_email_when_recipient_email_is_provided(): void
    {
        Mail::fake();

        $this->postJson('/api/notify', [
            'type' => 'grade_posted',
            'recipient_id' => 42,
            'recipient_email' => 'student@aastu.edu.et',
            'course_code' => 'SWEG5107',
            'message' => 'Your grade for SWEG5107 has been posted: A.',
        ])->assertStatus(202)
            ->assertJsonPath('title', 'New Grade Posted')
            ->assertJsonPath('channel', 'in_app+email')
            ->assertJsonPath('email_sent', true)
            ->assertJsonPath('email_error', null);

        Mail::assertSent(PortalNotificationMail::class, function (PortalNotificationMail $mail): bool {
            return $mail->hasTo('student@aastu.edu.et')
                && $mail->notification->type === 'grade_posted';
        });
    }

    public function test_notify_keeps_in_app_log_when_mail_delivery_fails(): void
    {
        Mail::shouldReceive('to')->once()->andThrow(new RuntimeException('SMTP connection refused'));

        $this->postJson('/api/notify', [
            'type' => 'grade_posted',
            'recipient_id' => 42,
            'recipient_email' => 'student@aastu.edu.et',
            'message' => 'Grade posted.',
        ])->assertStatus(202)
            ->assertJsonPath('channel', 'in_app')
            ->assertJsonPath('email_sent', false)
            ->assertJsonPath('email_error', 'SMTP connection refused');

        $this->assertDatabaseCount('notifications', 1);
    }

    public function test_invalid_notify_payload_is_rejected(): void
    {
        $this->postJson('/api/notify', [
            'type' => '',
            'recipient_email' => 'not-an-email',
            'message' => '',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['type', 'recipient_email', 'message']);
    }

    public function test_optional_api_key_protects_notify_when_configured(): void
    {
        Config::set('services.notification.api_key', 'secret-event-key');

        $this->postJson('/api/notify', [
            'type' => 'grade_posted',
            'message' => 'Unauthorized attempt.',
        ])->assertUnauthorized();

        $this->withHeader('X-Notification-Key', 'wrong-key')
            ->postJson('/api/notify', [
                'type' => 'grade_posted',
                'message' => 'Wrong key attempt.',
            ])->assertUnauthorized();

        $this->withHeader('X-Notification-Key', 'secret-event-key')
            ->postJson('/api/notify', [
                'type' => 'grade_posted',
                'message' => 'Authorized event.',
            ])->assertStatus(202);
    }

    public function test_users_only_see_their_own_notifications(): void
    {
        Notification::factory()->create(['recipient_id' => 42, 'message' => 'Mine']);
        Notification::factory()->create(['recipient_id' => 99, 'message' => 'Theirs']);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $this->withToken('student-token')->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonFragment(['message' => 'Mine'])
            ->assertJsonMissing(['message' => 'Theirs'])
            ->assertHeader('X-User-Role', 'student');
    }

    public function test_admins_see_all_notifications_and_can_filter_by_recipient(): void
    {
        Notification::factory()->create(['recipient_id' => 42, 'message' => 'Mine']);
        Notification::factory()->create(['recipient_id' => 99, 'message' => 'Theirs']);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('admin', 1),
        ]);

        $this->withToken('admin-token')->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonFragment(['message' => 'Mine'])
            ->assertJsonFragment(['message' => 'Theirs']);

        $this->withToken('admin-token')->getJson('/api/notifications?recipient_id=99')
            ->assertOk()
            ->assertJsonFragment(['message' => 'Theirs'])
            ->assertJsonMissing(['message' => 'Mine']);
    }

    public function test_unread_count_mark_read_and_mark_all_read(): void
    {
        $mine = Notification::factory()->create(['recipient_id' => 42, 'read_at' => null]);
        $mine2 = Notification::factory()->create(['recipient_id' => 42, 'read_at' => null]);
        $other = Notification::factory()->create(['recipient_id' => 99, 'read_at' => null]);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $this->withToken('test-token')->getJson('/api/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('unread_count', 2);

        $this->withToken('test-token')->patchJson('/api/notifications/'.$other->id.'/read')
            ->assertForbidden();

        $this->withToken('test-token')->patchJson('/api/notifications/'.$mine->id.'/read')
            ->assertOk();

        $this->assertNotNull($mine->fresh()->read_at);

        $this->withToken('test-token')->postJson('/api/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('marked_read', 1);

        $this->assertNotNull($mine2->fresh()->read_at);
        $this->assertNull($other->fresh()->read_at);
    }

    public function test_missing_token_on_notifications_returns_unauthorized(): void
    {
        $this->getJson('/api/notifications')->assertUnauthorized();
    }

    private function authResponse(string $role, int $id): Response
    {
        return Http::response([
            'user' => [
                'id' => $id,
                'name' => 'Test User',
                'email' => 'user@example.com',
                'role' => $role,
            ],
        ]);
    }

    private function serviceUrl(string $service, string $path): string
    {
        return rtrim((string) config('services.'.$service.'.url'), '/').$path;
    }
}
