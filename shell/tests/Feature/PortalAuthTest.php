<?php

namespace Tests\Feature;

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PortalAuthTest extends TestCase
{
    public function test_login_page_uses_one_form_for_all_roles(): void
    {
        $this->get(route('login.show'))
            ->assertOk()
            ->assertSee('One login for students, instructors, and admins.')
            ->assertDontSee('Select role');
    }

    public function test_home_redirects_guests_to_login(): void
    {
        $this->get('/')->assertRedirect(route('login.show'));
    }

    public function test_login_stores_the_sanctum_token_and_user(): void
    {
        Http::fake([
            $this->authUrl('/api/login') => Http::response([
                'user' => [
                    'id' => 1,
                    'name' => 'Admin',
                    'email' => 'admin@gmail.com',
                    'role' => 'admin',
                ],
                'token' => 'token-123',
            ]),
        ]);

        $this->post(route('login.store'), [
            'email' => 'admin@gmail.com',
            'password' => '12345678',
        ])
            ->assertRedirect(route('dashboard'))
            ->assertSessionHas('portal.token', 'token-123')
            ->assertSessionHas('portal.user.role', 'admin');

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->authUrl('/api/login')
            && $request['email'] === 'admin@gmail.com');
    }

    public function test_login_shows_auth_service_errors(): void
    {
        Http::fake([
            $this->authUrl('/api/login') => Http::response([
                'message' => 'The provided credentials are incorrect.',
            ], 401),
        ]);

        $this->from(route('login.show'))
            ->post(route('login.store'), [
                'email' => 'admin@gmail.com',
                'password' => 'wrong-password',
            ])
            ->assertRedirect(route('login.show'))
            ->assertSessionHasErrors('email')
            ->assertSessionMissing('portal.token');
    }

    public function test_dashboard_shows_role_specific_navigation(): void
    {
        $user = [
            'id' => 1,
            'name' => 'Admin',
            'email' => 'admin@gmail.com',
            'role' => 'admin',
        ];

        Http::fake([
            $this->authUrl('/api/me') => Http::response(['user' => $user]),
        ]);

        $this->withSession([
            'portal.token' => 'token-123',
            'portal.user' => $user,
        ])
            ->get(route('dashboard'))
            ->assertOk()
            ->assertSee('Users &amp; Roles', false)
            ->assertDontSee('Pay your fees');
    }

    public function test_logout_clears_the_session(): void
    {
        Http::fake([
            $this->authUrl('/api/logout') => Http::response(['message' => 'Logged out successfully.']),
        ]);

        $this->withSession([
            'portal.token' => 'token-123',
            'portal.user' => ['role' => 'admin'],
        ])
            ->post(route('logout'))
            ->assertRedirect(route('login.show'))
            ->assertSessionMissing('portal.token')
            ->assertSessionMissing('portal.user');

        Http::assertSent(fn (Request $request): bool => $request->url() === $this->authUrl('/api/logout'));
    }

    private function authUrl(string $path): string
    {
        return rtrim(config('services.auth.url'), '/').$path;
    }
}
