<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class AdminRegistrationTest extends TestCase
{
    use RefreshDatabase;

    #[TestWith(['student', 'Student'])]
    #[TestWith(['instructor', 'Instructor'])]
    public function test_admin_can_register_students_and_instructors(string $role, string $label): void
    {
        $this->withToken($this->adminToken())
            ->postJson('/api/admin/register', [
                'name' => 'New User',
                'email' => $role.'@example.com',
                'password' => 'password123',
                'role' => $role,
            ])
            ->assertCreated()
            ->assertJsonPath('message', $label.' registered successfully.')
            ->assertJsonPath('user.role', $role)
            ->assertJsonStructure(['message', 'user']);

        $created = User::query()->whereEmail($role.'@example.com')->firstOrFail();

        $this->assertSame($role, $created->role);
        $this->assertTrue(Hash::check('password123', $created->password));
    }

    public function test_registration_requires_authentication(): void
    {
        $this->postJson('/api/admin/register', [])
            ->assertUnauthorized();
    }

    public function test_non_admin_cannot_register_users(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => 'student'])->save();

        $this->withToken($user->createToken('auth-token')->plainTextToken)
            ->postJson('/api/admin/register', [
                'name' => 'Blocked User',
                'email' => 'blocked@example.com',
                'password' => 'password123',
                'role' => 'student',
            ])
            ->assertForbidden();

        $this->assertDatabaseMissing('users', ['email' => 'blocked@example.com']);
    }

    public function test_admin_cannot_register_another_admin(): void
    {
        $this->withToken($this->adminToken())
            ->postJson('/api/admin/register', [
                'name' => 'Another Admin',
                'email' => 'another-admin@example.com',
                'password' => 'password123',
                'role' => 'admin',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('role');

        $this->assertDatabaseMissing('users', ['email' => 'another-admin@example.com']);
    }

    public function test_registration_validates_required_fields(): void
    {
        $this->withToken($this->adminToken())
            ->postJson('/api/admin/register', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'email', 'password', 'role']);
    }

    public function test_registration_rejects_duplicate_email(): void
    {
        $existing = User::factory()->create();

        $this->withToken($this->adminToken())
            ->postJson('/api/admin/register', [
                'name' => 'Duplicate User',
                'email' => $existing->email,
                'password' => 'password123',
                'role' => 'instructor',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
    }

    private function adminToken(): string
    {
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();

        return $admin->createToken('auth-token')->plainTextToken;
    }
}
