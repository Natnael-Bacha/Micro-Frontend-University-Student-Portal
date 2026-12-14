@extends('layouts.portal')

@section('title', 'Users | Student Portal')

@section('body')
    <div class="admin-page">
        @include('admin.partials.tabs', ['active' => 'users'])

        <main class="admin-panel">
            <div class="panel-header">
                <div>
                    <h1>Users</h1>
                    <p class="muted">Current students, instructors, and admins.</p>
                </div>
                <a class="button-link" href="{{ route('admin.users.create') }}">Create user</a>
            </div>

            @if ($errors->any())
                <div class="alert error" role="alert">{{ $errors->first() }}</div>
            @endif

            @if (session('status'))
                <div class="alert success" role="status">{{ session('status') }}</div>
            @endif

            @if (! $serviceAvailable)
                <div class="alert warning" role="status">Auth service is unavailable. User data could not be loaded.</div>
            @endif

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Role</th>
                            <th>Created</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($users as $user)
                            <tr>
                                <td><strong>{{ $user['name'] ?? '-' }}</strong></td>
                                <td>{{ $user['email'] ?? '-' }}</td>
                                <td>
                                    <span class="role-badge {{ strtolower($user['role'] ?? 'student') }}">
                                        {{ ucfirst($user['role'] ?? 'student') }}
                                    </span>
                                </td>
                                <td>
                                    {{ isset($user['created_at']) ? \Illuminate\Support\Carbon::parse($user['created_at'])->format('M d, Y') : '-' }}
                                </td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="4" class="empty">No users found.</td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </main>
    </div>
@endsection
