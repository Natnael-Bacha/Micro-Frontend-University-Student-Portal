<?php

namespace Tests\Feature;

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AdminUserTest extends TestCase
{
    public function test_admin_can_view_users_tab(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->authUrl('/api/admin/users') => Http::response([
                'users' => [
                    ['id' => 1, 'name' => 'Admin', 'email' => 'admin@gmail.com', 'role' => 'admin', 'created_at' => now()],
                    ['id' => 2, 'name' => 'Jane Doe', 'email' => 'jane@example.com', 'role' => 'student', 'created_at' => now()],
                    ['id' => 3, 'name' => 'John Roe', 'email' => 'john@example.com', 'role' => 'instructor', 'created_at' => now()],
                ],
            ]),
        ]);

        $this->withSession($this->adminSession())
            ->get(route('admin.users.index'))
            ->assertOk()
            ->assertSee('Users')
            ->assertSee('Create user')
            ->assertSee('jane@example.com')
            ->assertSee('Instructor')
            ->assertSee('soon', false);

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->authUrl('/api/admin/users')
            && $request->header('Authorization') === ['Bearer token-123']);
    }

    public function test_non_admin_users_cannot_open_users_tab(): void
    {
        $this->withSession([
            'portal.token' => 'token-123',
            'portal.user' => ['role' => 'student'],
        ])
            ->get(route('admin.users.index'))
            ->assertRedirect(route('dashboard'))
            ->assertSessionHasErrors('role');
    }

    public function test_expired_admin_session_is_cleared(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->authUrl('/api/admin/users') => Http::response(['message' => 'Unauthenticated.'], 401),
        ]);

        $this->withSession($this->adminSession())
            ->get(route('admin.users.index'))
            ->assertRedirect(route('login.show'))
            ->assertSessionHasErrors('email')
            ->assertSessionMissing('portal.token');
    }

    public function test_users_tab_shows_warning_when_service_is_unavailable(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->authUrl('/api/admin/users') => Http::failedConnection(),
        ]);

        $this->withSession($this->adminSession())
            ->get(route('admin.users.index'))
            ->assertOk()
            ->assertSee('Auth service is unavailable', false)
            ->assertSee('No users found.');
    }

    public function test_admin_can_view_the_registration_form(): void
    {
        $this->withSession($this->adminSession())
            ->get(route('admin.users.create'))
            ->assertOk()
            ->assertSee('Create a user')
            ->assertSee('Instructor (teacher)')
            ->assertSee('soon', false);
    }

    public function test_guests_are_redirected_to_login(): void
    {
        $this->get(route('admin.users.index'))
            ->assertRedirect(route('login.show'));

        $this->get(route('admin.users.create'))
            ->assertRedirect(route('login.show'));
    }

    public function test_non_admin_users_cannot_open_the_form(): void
    {
        $this->withSession([
            'portal.token' => 'token-123',
            'portal.user' => ['role' => 'student'],
        ])
            ->get(route('admin.users.create'))
            ->assertRedirect(route('dashboard'))
            ->assertSessionHasErrors('role');
    }

    public function test_admin_can_register_a_student(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->authUrl('/api/admin/register') => Http::response([
                'message' => 'Student registered successfully.',
                'user' => ['id' => 2, 'role' => 'student'],
            ], 201),
        ]);

        $this->withSession($this->adminSession())
            ->post(route('admin.users.store'), [
                'name' => 'Jane Doe',
                'email' => 'jane@example.com',
                'password' => 'password123',
                'role' => 'student',
            ])
            ->assertRedirect(route('admin.users.index'))
            ->assertSessionHas('status', 'Student registered successfully.');

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->authUrl('/api/admin/register')
            && $request->header('Authorization') === ['Bearer token-123']
            && $request['role'] === 'student');
    }

    public function test_registration_validates_input_before_calling_the_service(): void
    {
        Http::preventStrayRequests();

        $this->from(route('admin.users.create'))
            ->withSession($this->adminSession())
            ->post(route('admin.users.store'), [])
            ->assertRedirect(route('admin.users.create'))
            ->assertSessionHasErrors(['name', 'email', 'password', 'role']);

        Http::assertNothingSent();
    }

    public function test_auth_service_validation_errors_are_forwarded(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->authUrl('/api/admin/register') => Http::response([
                'message' => 'The email has already been taken.',
                'errors' => ['email' => ['The email has already been taken.']],
            ], 422),
        ]);

        $this->from(route('admin.users.create'))
            ->withSession($this->adminSession())
            ->post(route('admin.users.store'), [
                'name' => 'Jane Doe',
                'email' => 'taken@example.com',
                'password' => 'password123',
                'role' => 'instructor',
            ])
            ->assertSessionHasErrors('email');
    }

    public function test_unavailable_auth_service_shows_an_error(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->authUrl('/api/admin/register') => Http::failedConnection(),
        ]);

        $this->from(route('admin.users.create'))
            ->withSession($this->adminSession())
            ->post(route('admin.users.store'), [
                'name' => 'Jane Doe',
                'email' => 'jane@example.com',
                'password' => 'password123',
                'role' => 'student',
            ])
            ->assertSessionHasErrors('email');
    }

    public function test_admin_dashboard_links_to_users_tab(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            $this->authUrl('/api/me') => Http::response([
                'user' => ['id' => 1, 'name' => 'Admin', 'email' => 'admin@gmail.com', 'role' => 'admin'],
            ]),
        ]);

        $this->withSession($this->adminSession())
            ->get(route('dashboard'))
            ->assertOk()
            ->assertSee(route('admin.users.index'));
    }

    private function adminSession(): array
    {
        return [
            'portal.token' => 'token-123',
            'portal.user' => [
                'id' => 1,
                'name' => 'Admin',
                'email' => 'admin@gmail.com',
                'role' => 'admin',
            ],
        ];
    }

    private function authUrl(string $path): string
    {
        return rtrim(config('services.auth.url'), '/').$path;
    }
}
