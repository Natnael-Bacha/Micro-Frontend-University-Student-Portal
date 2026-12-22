<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserLookupController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        abort_unless(
            in_array($request->user()->role, ['instructor', 'admin'], true),
            403,
            'Forbidden.',
        );

        $validated = $request->validate([
            'ids' => ['required', 'string', 'regex:/^\d+(,\d+)*$/'],
        ]);

        $ids = collect(explode(',', $validated['ids']))
            ->map(fn (string $id): int => (int) $id)
            ->filter(fn (int $id): bool => $id > 0)
            ->unique()
            ->take(500)
            ->values();

        $users = User::query()
            ->whereIn('id', $ids)
            ->orderBy('id')
            ->get(['id', 'name', 'email']);

        return response()->json(['users' => $users]);
    }
}
