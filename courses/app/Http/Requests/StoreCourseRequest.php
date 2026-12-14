<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreCourseRequest extends FormRequest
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
            'code' => ['required', 'string', 'max:20', 'unique:courses,code'],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string'],
            'credit_hours' => ['required', 'integer', 'min:1', 'max:12'],
            'semester' => ['required', 'string', 'max:50'],
            'instructor_id' => ['required', 'integer', 'min:1'],
        ];
    }
}
