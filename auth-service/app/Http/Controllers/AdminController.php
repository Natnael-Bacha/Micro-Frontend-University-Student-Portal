<?php

namespace App\Http\Controllers;

use App\Http\Requests\AdminRegisterUserRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

class AdminController extends Controller
{
    public function index(): JsonResponse
    {
        Gate::authorize('admin');

        return response()->json([
            'users' => User::query()
                ->orderBy('name')
                ->get(['id', 'name', 'email', 'role', 'created_at']),
        ]);
    }

    public function register(AdminRegisterUserRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $user = new User([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => $validated['password'],
        ]);

        $user->forceFill(['role' => $validated['role']])->save();

        return response()->json([
            'message' => ucfirst($validated['role']).' registered successfully.',
            'user' => $user,
        ], 201);
    }
}
