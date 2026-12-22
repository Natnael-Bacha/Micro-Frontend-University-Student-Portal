<?php

namespace App\Http\Requests;

use App\Models\Grade;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreGradeRequest extends FormRequest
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
        $assessment = $this->input('assessment', 'Final Exam');
        $limit = is_string($assessment) ? Grade::maxScoreFor($assessment) ?? 50 : 50;

        return [
            'course_id' => ['bail', 'required', 'integer', 'min:1'],
            'student_id' => [
                'bail',
                'required',
                'integer',
                'min:1',
                Rule::unique('grades', 'student_id')
                    ->where('course_id', $this->integer('course_id'))
                    ->where('assessment', is_string($assessment) ? $assessment : 'Final Exam'),
            ],
            'assessment' => ['sometimes', 'required', 'string', Rule::in(Grade::assessmentNames())],
            'score' => ['required', 'numeric', 'min:0', 'max:'.$limit, 'decimal:0,2'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'student_id.unique' => 'This student already has a grade for this course.',
            'score.max' => 'The score must not be greater than the assessment maximum.',
        ];
    }
}
