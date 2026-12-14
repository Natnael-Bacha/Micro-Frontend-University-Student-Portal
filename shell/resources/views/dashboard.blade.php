@extends('layouts.portal')

@section('title', 'Dashboard | Student Portal')

@section('body')
    @php
        $role = $user['role'] ?? 'student';
        $name = $user['name'] ?? 'User';
        $links = match ($role) {
            'instructor' => [
                ['badge' => 'C', 'title' => 'Courses', 'description' => 'Manage your courses', 'href' => '#'],
                ['badge' => 'G', 'title' => 'Grades', 'description' => 'Enter and review grades', 'href' => '#'],
                ['badge' => 'R', 'title' => 'Reports', 'description' => 'Filter and export results', 'href' => '#'],
                ['badge' => 'N', 'title' => 'Notifications', 'description' => 'Send student updates', 'href' => '#'],
            ],
            'admin' => [
                ['badge' => 'U', 'title' => 'Users & Roles', 'description' => 'Manage accounts and roles', 'href' => route('admin.users.index')],
                ['badge' => 'C', 'title' => 'Courses', 'description' => 'Oversee the course catalog', 'href' => '#'],
                ['badge' => 'R', 'title' => 'Reports', 'description' => 'Review system reports', 'href' => '#'],
                ['badge' => 'S', 'title' => 'Settings', 'description' => 'Configure the portal', 'href' => '#'],
            ],
            default => [
                ['badge' => 'C', 'title' => 'Courses', 'description' => 'View your enrolled courses', 'href' => '#'],
                ['badge' => 'G', 'title' => 'Grades', 'description' => 'Check your results', 'href' => '#'],
                ['badge' => 'P', 'title' => 'Payments', 'description' => 'Pay your fees', 'href' => '#'],
                ['badge' => 'N', 'title' => 'Notifications', 'description' => 'Read recent messages', 'href' => '#'],
            ],
        };
    @endphp

    <div class="dashboard">
        <header class="topbar">
            <div class="brand">
                <span class="brand-mark">AASTU</span>
                <span>Student Portal</span>
            </div>

            <form method="POST" action="{{ route('logout') }}">
                @csrf
                <div class="account">
                    <span class="avatar">{{ strtoupper(substr($name, 0, 1)) }}</span>
                    <div>
                        <strong>{{ $name }}</strong>
                        <small>{{ ucfirst($role) }}</small>
                    </div>
                    <button type="submit" class="secondary">Sign out</button>
                </div>
            </form>
        </header>

        <main class="main">
            @if (session('status'))
                <div class="alert success" role="status">{{ session('status') }}</div>
            @endif

            @if (! ($serviceAvailable ?? true))
                <div class="alert warning" role="status">Auth service is unavailable. Showing your last saved session.</div>
            @endif

            <div class="intro">
                <h1>Welcome, {{ $name }}</h1>
                <p>You are signed in as {{ ucfirst($role) }}. The same login works for every role.</p>
            </div>

            <section class="tiles">
                @foreach ($links as $link)
                    <a class="tile" href="{{ $link['href'] }}">
                        <span class="tile-icon">{{ $link['badge'] }}</span>
                        <span>
                            <strong>{{ $link['title'] }}</strong>
                            <small>{{ $link['description'] }}</small>
                        </span>
                    </a>
                @endforeach
            </section>
        </main>
    </div>
@endsection
