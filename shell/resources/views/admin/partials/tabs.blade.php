@php
    $active = $active ?? 'users';
@endphp

<nav class="tabs" aria-label="Admin sections">
    <a class="tab {{ $active === 'users' ? 'active' : '' }}" href="{{ route('admin.users.index') }}" @if ($active === 'users') aria-current="page" @endif>
        Users
    </a>
    <span class="tab soon" aria-disabled="true">Courses <small>soon</small></span>
    <span class="tab soon" aria-disabled="true">Reports <small>soon</small></span>
    <span class="tab soon" aria-disabled="true">Settings <small>soon</small></span>
</nav>
