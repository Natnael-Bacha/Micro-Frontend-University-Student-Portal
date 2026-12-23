<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class NotificationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type,
            'recipient_id' => $this->recipient_id,
            'recipient_email' => $this->recipient_email,
            'title' => $this->title,
            'message' => $this->message,
            'course_id' => $this->course_id,
            'course_code' => $this->course_code,
            'reference' => $this->reference,
            'amount' => $this->amount !== null ? (float) $this->amount : null,
            'currency' => $this->currency,
            'metadata' => $this->metadata,
            'channel' => $this->channel,
            'email_sent' => (bool) $this->email_sent,
            'email_error' => $this->email_error,
            'read_at' => $this->read_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
