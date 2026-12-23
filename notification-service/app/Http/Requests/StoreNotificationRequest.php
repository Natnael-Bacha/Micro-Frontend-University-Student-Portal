<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreNotificationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'type' => ['required', 'string', 'max:60'],
            'recipient_id' => ['nullable', 'integer', 'min:1'],
            'recipient_email' => ['nullable', 'email', 'max:255'],
            'title' => ['nullable', 'string', 'max:255'],
            'message' => ['required', 'string', 'max:2000'],
            'course_id' => ['nullable', 'integer', 'min:1'],
            'course_code' => ['nullable', 'string', 'max:20'],
            'reference' => ['nullable', 'string', 'max:100'],
            'amount' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'currency' => ['nullable', 'string', 'max:3'],
            'metadata' => ['nullable', 'array'],
            'send_email' => ['sometimes', 'boolean'],
        ];
    }
}
