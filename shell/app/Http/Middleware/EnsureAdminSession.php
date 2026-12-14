<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAdminSession
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->session()->has('portal.token')) {
            return redirect()->route('login.show');
        }

        if ($request->session()->get('portal.user.role') !== 'admin') {
            return redirect()->route('dashboard')->withErrors(['role' => 'Admin access required.']);
        }

        return $next($request);
    }
}
