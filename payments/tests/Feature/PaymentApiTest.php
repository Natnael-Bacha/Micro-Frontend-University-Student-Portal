<?php

namespace Tests\Feature;

use App\Models\Payment;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PaymentApiTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_students_can_make_a_sandbox_payment_and_notify(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
            $this->serviceUrl('notification', '/api/notify') => Http::response(['message' => 'Queued.'], 202),
        ]);

        $response = $this->withToken('test-token')->postJson('/api/payments', [
            'course_id' => 7,
            'course_code' => 'SWEG5107',
            'course_title' => 'Software Component Design',
            'semester' => '2026-1',
            'description' => 'SWEG5107 tuition fee',
            'amount' => 1500,
            'currency' => 'ETB',
        ]);

        $response->assertCreated()
            ->assertJsonPath('student_id', 42)
            ->assertJsonPath('course_id', 7)
            ->assertJsonPath('amount', 1500)
            ->assertJsonPath('currency', 'ETB')
            ->assertJsonPath('provider', 'sandbox')
            ->assertJsonPath('status', 'completed')
            ->assertHeader('X-User-Role', 'student')
            ->assertHeader('X-User-Id', '42');

        $reference = (string) $response->json('reference');
        $this->assertStringStartsWith('SBX-7-', $reference);

        $this->assertDatabaseHas('payments', [
            'student_id' => 42,
            'course_code' => 'SWEG5107',
            'reference' => $reference,
            'status' => 'completed',
        ]);

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->serviceUrl('notification', '/api/notify')
            && $request['type'] === 'payment_completed'
            && $request['recipient_id'] === 42
            && $request['reference'] === $reference);
    }

    public function test_notification_failure_does_not_fail_payment(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
            $this->serviceUrl('notification', '/api/notify') => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->postJson('/api/payments', [
            'description' => 'Semester registration fee',
            'amount' => 2000,
        ])->assertCreated();

        $this->assertDatabaseCount('payments', 1);
    }

    public function test_invalid_payment_payload_is_rejected(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $this->withToken('test-token')->postJson('/api/payments', [
            'description' => '',
            'amount' => -50,
            'currency' => 'INVALID',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['description', 'amount', 'currency']);

        $this->assertDatabaseCount('payments', 0);
    }

    public function test_students_only_see_their_own_payments(): void
    {
        Payment::factory()->create(['student_id' => 42, 'reference' => 'SBX-MINE']);
        Payment::factory()->create(['student_id' => 99, 'reference' => 'SBX-OTHER']);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $this->withToken('test-token')->getJson('/api/payments')
            ->assertOk()
            ->assertJsonFragment(['reference' => 'SBX-MINE'])
            ->assertJsonMissing(['reference' => 'SBX-OTHER']);
    }

    public function test_students_cannot_view_another_students_receipt(): void
    {
        $otherPayment = Payment::factory()->create(['student_id' => 99]);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $this->withToken('test-token')->getJson('/api/payments/'.$otherPayment->id)
            ->assertForbidden();
    }

    public function test_instructors_cannot_access_payments(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('instructor', 55),
        ]);

        $this->withToken('test-token')->getJson('/api/payments')->assertForbidden();
        $this->withToken('test-token')->getJson('/api/payments/summary')->assertForbidden();
        $this->withToken('test-token')->postJson('/api/payments', [
            'description' => 'Fee',
            'amount' => 500,
        ])->assertForbidden();
    }

    public function test_admins_can_list_all_payments_and_filter_by_student(): void
    {
        Payment::factory()->create(['student_id' => 42, 'reference' => 'SBX-S42']);
        Payment::factory()->create(['student_id' => 77, 'reference' => 'SBX-S77']);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('admin', 1),
        ]);

        $this->withToken('test-token')->getJson('/api/payments')
            ->assertOk()
            ->assertJsonFragment(['reference' => 'SBX-S42'])
            ->assertJsonFragment(['reference' => 'SBX-S77']);

        $this->withToken('test-token')->getJson('/api/payments?student_id=42')
            ->assertOk()
            ->assertJsonFragment(['reference' => 'SBX-S42'])
            ->assertJsonMissing(['reference' => 'SBX-S77']);
    }

    public function test_summary_returns_student_totals(): void
    {
        Payment::factory()->create(['student_id' => 42, 'amount' => 1500, 'currency' => 'ETB', 'status' => 'completed']);
        Payment::factory()->create(['student_id' => 42, 'amount' => 1000, 'currency' => 'ETB', 'status' => 'completed']);
        Payment::factory()->create(['student_id' => 42, 'amount' => 500, 'currency' => 'ETB', 'status' => 'pending']);
        Payment::factory()->create(['student_id' => 99, 'amount' => 9000, 'currency' => 'ETB', 'status' => 'completed']);

        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $this->withToken('test-token')->getJson('/api/payments/summary')
            ->assertOk()
            ->assertJsonPath('total_paid', 2500)
            ->assertJsonPath('currency', 'ETB')
            ->assertJsonPath('totals_by_currency.ETB', 2500)
            ->assertJsonPath('payment_count', 2)
            ->assertJsonPath('pending_count', 1)
            ->assertJsonPath('total_records', 3)
            ->assertJsonPath('provider', 'sandbox');
    }

    public function test_empty_summary_serializes_totals_by_currency_as_object(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => $this->authResponse('student', 42),
        ]);

        $response = $this->withToken('test-token')->getJson('/api/payments/summary')
            ->assertOk()
            ->assertJsonPath('total_paid', 0)
            ->assertJsonPath('payment_count', 0);

        $this->assertStringContainsString('"totals_by_currency":{}', $response->getContent());
    }

    public function test_missing_token_returns_unauthorized(): void
    {
        $this->getJson('/api/payments')->assertUnauthorized();
    }

    public function test_auth_service_outage_returns_service_unavailable(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->serviceUrl('auth', '/api/me') => Http::failedConnection(),
        ]);

        $this->withToken('test-token')->getJson('/api/payments')
            ->assertStatus(503)
            ->assertJson(['message' => 'Auth service is unavailable.']);
    }

    private function authResponse(string $role, int $id): PromiseInterface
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
