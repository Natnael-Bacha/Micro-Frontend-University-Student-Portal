@extends('layouts.portal')

@section('title', 'Create user | Student Portal')

@section('body')
    <div class="admin-page">
        @include('admin.partials.tabs', ['active' => 'users'])

        <main class="admin-panel">
            <a class="back-link" href="{{ route('admin.users.index') }}">Back to users</a>

            <section class="card">
                <div class="brand">
                    <span class="brand-mark">AASTU</span>
                    <span>Student Portal</span>
                </div>

                <h1>Create a user</h1>
                <p class="muted">Admins can create student and instructor accounts.</p>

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

                <form method="POST" action="{{ route('admin.users.store') }}" class="form">
                    @csrf

                    <div class="field">
                        <label for="name">Name</label>
                        <input id="name" name="name" type="text" value="{{ old('name') }}" autocomplete="name" required>
                    </div>

                    <div class="field">
                        <label for="email">Email</label>
                        <input id="email" name="email" type="email" value="{{ old('email') }}" autocomplete="email" required>
                    </div>

                    <div class="field">
                        <label for="password">Password</label>
                        <input id="password" name="password" type="password" autocomplete="new-password" minlength="8" required>
                    </div>

                    <div class="field">
                        <label for="role">Role</label>
                        <select id="role" name="role" required>
                            <option value="student" @selected(old('role', 'student') === 'student')>Student</option>
                            <option value="instructor" @selected(old('role') === 'instructor')>Instructor (teacher)</option>
                        </select>
                    </div>

                    <button type="submit">Create account</button>
                </form>
            </section>
        </main>
    </div>
@endsection
