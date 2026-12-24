<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>{{ $notification->title }}</title>
</head>
<body style="margin:0;padding:24px;background-color:#f1f5f9;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <tr>
            <td style="padding:20px 28px;background:#4f46e5;color:#ffffff;">
                <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;opacity:0.85;">
                    AASTU Student Portal
                </p>
                <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;">
                    {{ $notification->title }}
                </h1>
            </td>
        </tr>
        <tr>
            <td style="padding:24px 28px;">
                <p style="margin:0 0 16px;font-size:12px;font-weight:600;color:#4338ca;text-transform:uppercase;letter-spacing:0.08em;">
                    {{ str_replace('_', ' ', $notification->type) }}
                </p>
                <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#334155;">
                    {{ $notification->message }}
                </p>

                @if ($notification->course_code || $notification->reference || $notification->amount !== null)
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 16px;font-size:13px;">
                        @if ($notification->course_code)
                            <tr>
                                <td style="padding:4px 0;color:#64748b;">Course</td>
                                <td style="padding:4px 0;text-align:right;font-weight:600;color:#0f172a;">{{ $notification->course_code }}</td>
                            </tr>
                        @endif
                        @if ($notification->reference)
                            <tr>
                                <td style="padding:4px 0;color:#64748b;">Reference</td>
                                <td style="padding:4px 0;text-align:right;font-weight:600;color:#0f172a;font-family:monospace;">{{ $notification->reference }}</td>
                            </tr>
                        @endif
                        @if ($notification->amount !== null)
                            <tr>
                                <td style="padding:4px 0;color:#64748b;">Amount</td>
                                <td style="padding:4px 0;text-align:right;font-weight:600;color:#0f172a;">{{ number_format((float) $notification->amount, 2) }} {{ $notification->currency ?? 'ETB' }}</td>
                            </tr>
                        @endif
                    </table>
                @endif
            </td>
        </tr>
        <tr>
            <td style="padding:16px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
                This is an automated message from the Micro-Frontend University Student Portal Notification Service.
            </td>
        </tr>
    </table>
</body>
</html>
