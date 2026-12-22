<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class IndexGradeRequest extends FormRequest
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
            'course_id' => ['sometimes', 'integer', 'min:1'],
            'student_id' => ['sometimes', 'integer', 'min:1'],
            'semester' => ['sometimes', 'string', 'max:50'],
            'assessment' => ['sometimes', 'string', 'max:100'],
        ];
    }
}
