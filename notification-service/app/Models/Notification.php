<?php

namespace App\Models;

use Database\Factories\NotificationFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Notification extends Model
{
    /** @use HasFactory<NotificationFactory> */
    use HasFactory;

    protected $fillable = [
        'type',
        'recipient_id',
        'recipient_email',
        'title',
        'message',
        'course_id',
        'course_code',
        'reference',
        'amount',
        'currency',
        'metadata',
        'channel',
        'email_sent',
        'email_error',
        'read_at',
    ];

    protected function casts(): array
    {
        return [
            'recipient_id' => 'integer',
            'course_id' => 'integer',
            'amount' => 'decimal:2',
            'metadata' => 'array',
            'email_sent' => 'boolean',
            'read_at' => 'datetime',
        ];
    }
}
