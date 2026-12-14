<?php

namespace App\Http\Controllers;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\View\View;

class PortalAuthController extends Controller
{
    public function home(): RedirectResponse
    {
        return redirect()->route(
            session()->has('portal.token') ? 'dashboard' : 'login.show'
        );
    }

    public function showLogin(): RedirectResponse|View
    {
        if (session()->has('portal.token')) {
            return redirect()->route('dashboard');
        }

        return view('auth.login');
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        try {
            $response = Http::timeout(5)->post($this->authUrl('/api/login'), $credentials);
        } catch (ConnectionException $exception) {
            return back()
                ->withInput($request->only('email'))
                ->withErrors(['email' => 'The authentication service is unavailable.']);
        }

        if ($response->failed()) {
            return back()
                ->withInput($request->only('email'))
                ->withErrors(['email' => $response->json('message') ?: 'Invalid email or password.']);
        }

        $request->session()->put([
            'portal.token' => $response->json('token'),
            'portal.user' => $response->json('user'),
        ]);

        return redirect()->route('dashboard')->with('status', 'Signed in successfully.');
    }

    public function dashboard(Request $request): RedirectResponse|View
    {
        if (! $request->session()->has('portal.token')) {
            return redirect()->route('login.show');
        }

        try {
            $response = Http::timeout(5)
                ->withToken($request->session()->get('portal.token'))
                ->get($this->authUrl('/api/me'));
        } catch (ConnectionException $exception) {
            return view('dashboard', [
                'user' => $request->session()->get('portal.user', []),
                'serviceAvailable' => false,
            ]);
        }

        if ($response->failed()) {
            $request->session()->forget(['portal.token', 'portal.user']);

            return redirect()->route('login.show')
                ->withErrors(['email' => 'Your session has expired. Please sign in again.']);
        }

        $user = $response->json('user', $request->session()->get('portal.user', []));
        $request->session()->put('portal.user', $user);

        return view('dashboard', [
            'user' => $user,
            'serviceAvailable' => true,
        ]);
    }

    public function logout(Request $request): RedirectResponse
    {
        $token = $request->session()->get('portal.token');

        if ($token) {
            try {
                Http::timeout(5)->withToken($token)->post($this->authUrl('/api/logout'));
            } catch (ConnectionException) {
            }
        }

        $request->session()->forget(['portal.token', 'portal.user']);

        return redirect()->route('login.show')->with('status', 'Signed out successfully.');
    }

    private function authUrl(string $path): string
    {
        return rtrim(config('services.auth.url', 'http://127.0.0.1:8004'), '/').$path;
    }
}
