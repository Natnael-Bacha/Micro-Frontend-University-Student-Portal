<?php

namespace App\Http\Requests;

use App\Models\Grade;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class UpdateGradeRequest extends FormRequest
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
        $grade = $this->route('grade');
        $limit = $grade instanceof Grade
            ? (Grade::maxScoreFor($grade->assessment) ?? (int) $grade->max_score)
            : 50;

        return [
            'score' => ['required', 'numeric', 'min:0', 'max:'.$limit, 'decimal:0,2'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'score.max' => 'The score must not be greater than the assessment maximum.',
        ];
    }
}
