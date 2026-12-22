<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateWithAuthService
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $token = $request->bearerToken();

        if (! $token) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        try {
            $authResponse = Http::connectTimeout(3)
                ->timeout(5)
                ->withToken($token)
                ->get($this->serviceUrl('auth', '/api/me'));
        } catch (ConnectionException) {
            return response()->json(['message' => 'Auth service is unavailable.'], 503);
        }

        if (! $authResponse->successful()) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $user = $authResponse->json('user');

        if (! is_array($user)) {
            return response()->json(['message' => 'Invalid auth service response.'], 502);
        }

        $role = $user['role'] ?? null;

        if ($roles !== [] && ! in_array($role, $roles, true)) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $request->attributes->set('authUser', $user);

        $response = $next($request);
        $response->headers->set('X-User-Role', is_string($role) ? $role : '');
        $response->headers->set('X-User-Id', (string) ($user['id'] ?? ''));

        return $response;
    }

    private function serviceUrl(string $service, string $path): string
    {
        $url = config('services.'.$service.'.url');

        return rtrim(is_string($url) ? $url : '', '/').$path;
    }
}
