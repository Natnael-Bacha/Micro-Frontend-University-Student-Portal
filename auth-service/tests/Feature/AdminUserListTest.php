<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminUserListTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_list_users(): void
    {
        $admin = User::factory()->create(['email' => 'admin@example.com']);
        $admin->forceFill(['role' => 'admin'])->save();

        $student = User::factory()->create(['name' => 'Jane Student']);
        $student->forceFill(['role' => 'student'])->save();

        $instructor = User::factory()->create(['name' => 'John Instructor']);
        $instructor->forceFill(['role' => 'instructor'])->save();

        $this->withToken($admin->createToken('auth-token')->plainTextToken)
            ->getJson('/api/admin/users')
            ->assertOk()
            ->assertJsonCount(3, 'users')
            ->assertJsonFragment(['email' => 'admin@example.com', 'role' => 'admin'])
            ->assertJsonFragment(['email' => $student->email, 'role' => 'student'])
            ->assertJsonFragment(['email' => $instructor->email, 'role' => 'instructor'])
            ->assertJsonStructure([
                'users' => [
                    '*' => ['id', 'name', 'email', 'role', 'created_at'],
                ],
            ]);
    }

    public function test_listing_users_requires_authentication(): void
    {
        $this->getJson('/api/admin/users')->assertUnauthorized();
    }

    public function test_non_admin_cannot_list_users(): void
    {
        $student = User::factory()->create();
        $student->forceFill(['role' => 'student'])->save();

        $this->withToken($student->createToken('auth-token')->plainTextToken)
            ->getJson('/api/admin/users')
            ->assertForbidden();
    }
}
