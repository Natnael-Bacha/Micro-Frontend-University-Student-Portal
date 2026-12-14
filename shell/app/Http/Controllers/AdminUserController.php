<?php

namespace App\Http\Controllers;

use App\Http\Requests\AdminRegisterUserRequest;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Http;
use Illuminate\View\View;

class AdminUserController extends Controller
{
    public function index(): View|RedirectResponse
    {
        try {
            $response = Http::connectTimeout(3)
                ->timeout(5)
                ->withToken(session('portal.token'))
                ->get($this->authUrl('/api/admin/users'));
        } catch (ConnectionException) {
            return view('admin.users.index', [
                'users' => [],
                'serviceAvailable' => false,
            ]);
        }

        if ($response->status() === 401) {
            session()->forget(['portal.token', 'portal.user']);

            return redirect()->route('login.show')
                ->withErrors(['email' => 'Your session has expired. Please sign in again.']);
        }

        if ($response->failed()) {
            return view('admin.users.index', [
                'users' => [],
                'serviceAvailable' => false,
            ]);
        }

        $users = $response->json('users', []);

        return view('admin.users.index', [
            'users' => is_array($users) ? $users : [],
            'serviceAvailable' => true,
        ]);
    }

    public function create(): View
    {
        return view('admin.users.create');
    }

    public function store(AdminRegisterUserRequest $request): RedirectResponse
    {
        try {
            $response = Http::connectTimeout(3)
                ->timeout(5)
                ->withToken($request->session()->get('portal.token'))
                ->post($this->authUrl('/api/admin/register'), $request->validated());
        } catch (ConnectionException) {
            return back()
                ->withInput($request->except('password'))
                ->withErrors(['email' => 'The authentication service is unavailable.']);
        }

        if ($response->failed()) {
            $errors = $response->json('errors');

            if (is_array($errors) && $errors !== []) {
                return back()->withInput($request->except('password'))->withErrors($errors);
            }

            return back()
                ->withInput($request->except('password'))
                ->withErrors(['email' => $response->json('message') ?: 'Unable to register the user.']);
        }

        $label = $request->input('role') === 'instructor' ? 'Instructor' : 'Student';

        return redirect()->route('admin.users.index')->with('status', $label.' registered successfully.');
    }

    private function authUrl(string $path): string
    {
        return rtrim(config('services.auth.url', 'http://127.0.0.1:8004'), '/').$path;
    }
}
