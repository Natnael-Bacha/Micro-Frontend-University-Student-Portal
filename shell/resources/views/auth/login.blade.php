@extends('layouts.portal')

@section('title', 'Sign in | Student Portal')

@section('body')
    <main class="shell">
        <section class="card">
            <div class="brand">
                <span class="brand-mark">AASTU</span>
                <span>Student Portal</span>
            </div>

            <h1>Sign in</h1>
            <p class="muted">One login for students, instructors, and admins.</p>

            @if ($errors->any())
                <div class="alert error" role="alert">
                    {{ $errors->first() }}
                </div>
            @endif

            @if (session('status'))
                <div class="alert success" role="status">
                    {{ session('status') }}
                </div>
            @endif

            <form method="POST" action="{{ route('login.store') }}" class="form">
                @csrf

                <div class="field">
                    <label for="email">Email</label>
                    <input id="email" name="email" type="email" value="{{ old('email') }}" autocomplete="email" required autofocus>
                </div>

                <div class="field">
                    <label for="password">Password</label>
                    <input id="password" name="password" type="password" autocomplete="current-password" required>
                </div>

                <button type="submit">Sign in</button>
            </form>

            <p class="footnote">Your role is read from your account after sign in.</p>
        </section>
    </main>
@endsection
