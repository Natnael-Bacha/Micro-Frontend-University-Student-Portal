<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title', config('app.name', 'Student Portal'))</title>
    <style>
        :root {
            --ink: #0f172a;
            --muted: #64748b;
            --line: #e2e8f0;
            --brand: #4338ca;
            --brand-dark: #3730a3;
            --surface: #ffffff;
            --canvas: #f1f5f9;
        }

        * { box-sizing: border-box; }

        body {
            margin: 0;
            min-height: 100vh;
            font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
            color: var(--ink);
            background: radial-gradient(circle at top left, #e0e7ff 0, var(--canvas) 42%);
        }

        .shell {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 2rem 1rem;
        }

        .card {
            width: min(100%, 27rem);
            padding: 2.25rem;
            background: var(--surface);
            border: 1px solid var(--line);
            border-radius: 1.25rem;
            box-shadow: 0 24px 60px rgba(15, 23, 42, 0.12);
        }

        .brand {
            display: flex;
            align-items: center;
            gap: 0.6rem;
            font-weight: 800;
            letter-spacing: 0.02em;
        }

        .brand-mark {
            display: grid;
            place-items: center;
            width: 2.2rem;
            height: 2.2rem;
            border-radius: 0.7rem;
            background: var(--brand);
            color: #fff;
            font-size: 0.85rem;
        }

        .brand span { color: var(--muted); font-weight: 600; }

        h1 { margin: 1.75rem 0 0.35rem; font-size: 1.8rem; line-height: 1.2; }
        .muted { margin: 0; color: var(--muted); font-size: 0.95rem; }

        .form { display: grid; gap: 1rem; margin-top: 1.75rem; }
        .field { display: grid; gap: 0.4rem; }

        label { font-size: 0.85rem; font-weight: 700; }

        input {
            width: 100%;
            padding: 0.8rem 0.9rem;
            border: 1px solid var(--line);
            border-radius: 0.7rem;
            font: inherit;
            outline: none;
        }

        input:focus, select:focus { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(67, 56, 202, 0.15); }

        select {
            width: 100%;
            padding: 0.8rem 0.9rem;
            border: 1px solid var(--line);
            border-radius: 0.7rem;
            background: #fff;
            font: inherit;
            outline: none;
        }

        .back-link {
            display: inline-block;
            margin-bottom: 1.25rem;
            color: var(--brand-dark);
            font-size: 0.85rem;
            font-weight: 700;
            text-decoration: none;
        }

        button {
            cursor: pointer;
            border: 0;
            border-radius: 0.7rem;
            padding: 0.85rem 1rem;
            background: var(--brand);
            color: #fff;
            font: inherit;
            font-weight: 700;
        }

        button:hover { background: var(--brand-dark); }

        button.secondary {
            background: #eef2ff;
            color: var(--brand-dark);
            padding: 0.55rem 0.9rem;
            font-size: 0.85rem;
        }

        button.secondary:hover { background: #e0e7ff; }

        .alert {
            margin-top: 1.25rem;
            padding: 0.75rem 0.9rem;
            border-radius: 0.7rem;
            font-size: 0.9rem;
            line-height: 1.4;
        }

        .alert.error { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
        .alert.success { background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; }
        .alert.warning { background: #fffbeb; color: #b45309; border: 1px solid #fde68a; }

        .footnote { margin: 1.5rem 0 0; color: var(--muted); font-size: 0.8rem; text-align: center; }

        .dashboard { min-height: 100vh; }

        .topbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            padding: 1rem clamp(1rem, 4vw, 3rem);
            background: var(--surface);
            border-bottom: 1px solid var(--line);
        }

        .account { display: flex; align-items: center; gap: 0.75rem; }
        .account div { display: grid; line-height: 1.25; }
        .account small { color: var(--muted); }

        .avatar {
            display: grid;
            place-items: center;
            width: 2.2rem;
            height: 2.2rem;
            border-radius: 999px;
            background: #eef2ff;
            color: var(--brand-dark);
            font-weight: 800;
        }

        .main { max-width: 68rem; margin: 0 auto; padding: 3rem clamp(1rem, 4vw, 3rem); }
        .intro h1 { margin-top: 0; }
        .intro p { color: var(--muted); }

        .tiles {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
            gap: 1rem;
            margin-top: 2rem;
        }

        .tile {
            display: flex;
            align-items: center;
            gap: 1rem;
            padding: 1.25rem;
            background: var(--surface);
            border: 1px solid var(--line);
            border-radius: 1rem;
            text-decoration: none;
            color: inherit;
            box-shadow: 0 8px 24px rgba(15, 23, 42, 0.05);
        }

        .tile:hover { border-color: var(--brand); transform: translateY(-2px); }
        .tile span:last-child { display: grid; gap: 0.25rem; }
        .tile small { color: var(--muted); }

        .tile-icon {
            display: grid;
            place-items: center;
            flex: 0 0 2.6rem;
            height: 2.6rem;
            border-radius: 0.8rem;
            background: #eef2ff;
            color: var(--brand-dark);
            font-weight: 800;
        }

        .admin-page { min-height: 100vh; }

        .tabs {
            display: flex;
            align-items: center;
            gap: 0.35rem;
            overflow-x: auto;
            padding: 0 clamp(1rem, 4vw, 3rem);
            background: var(--surface);
            border-bottom: 1px solid var(--line);
        }

        .tab {
            display: inline-flex;
            align-items: center;
            gap: 0.4rem;
            padding: 1rem 1.1rem;
            color: var(--muted);
            font-size: 0.9rem;
            font-weight: 700;
            text-decoration: none;
            white-space: nowrap;
            border-bottom: 2px solid transparent;
        }

        .tab.active { color: var(--brand-dark); border-bottom-color: var(--brand); }
        .tab.soon { cursor: default; opacity: 0.65; }
        .tab small { color: var(--muted); font-size: 0.7rem; font-weight: 600; text-transform: uppercase; }

        .admin-panel { max-width: 68rem; margin: 0 auto; padding: 2.5rem clamp(1rem, 4vw, 3rem); }

        .panel-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            margin-bottom: 1.5rem;
        }

        .panel-header h1 { margin: 0 0 0.35rem; }

        .button-link {
            display: inline-flex;
            align-items: center;
            border-radius: 0.7rem;
            padding: 0.7rem 1rem;
            background: var(--brand);
            color: #fff;
            font-size: 0.9rem;
            font-weight: 700;
            text-decoration: none;
            white-space: nowrap;
        }

        .button-link:hover { background: var(--brand-dark); }

        .table-wrap {
            overflow-x: auto;
            background: var(--surface);
            border: 1px solid var(--line);
            border-radius: 1rem;
            box-shadow: 0 8px 24px rgba(15, 23, 42, 0.05);
        }

        table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
        th, td { padding: 0.9rem 1rem; text-align: left; border-bottom: 1px solid var(--line); }
        th { color: var(--muted); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
        tbody tr:last-child td { border-bottom: 0; }
        td.empty { color: var(--muted); text-align: center; }

        .role-badge {
            display: inline-block;
            padding: 0.25rem 0.55rem;
            border-radius: 999px;
            background: #eef2ff;
            color: var(--brand-dark);
            font-size: 0.75rem;
            font-weight: 700;
        }

        .role-badge.admin { background: #fef3c7; color: #92400e; }
        .role-badge.instructor { background: #dcfce7; color: #166534; }

        @media (max-width: 640px) {
            .topbar { align-items: flex-start; flex-direction: column; }
            .card { padding: 1.75rem; }
            .panel-header { align-items: flex-start; flex-direction: column; }
        }
    </style>
</head>
<body>
    @yield('body')
</body>
</html>
