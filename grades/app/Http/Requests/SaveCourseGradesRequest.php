<?php

namespace App\Http\Requests;

use App\Models\Grade;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class SaveCourseGradesRequest extends FormRequest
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
        $rules = [
            'students' => ['required', 'array', 'min:1'],
            'students.*.student_id' => ['required', 'integer', 'min:1', 'distinct'],
        ];

        foreach (Grade::ASSESSMENTS as $key => $config) {
            $rules['students.*.'.$key] = [
                'nullable',
                'numeric',
                'min:0',
                'max:'.$config['max_score'],
                'decimal:0,2',
            ];
        }

        return $rules;
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        $messages = [
            'students.*.student_id.distinct' => 'Each student may only appear once.',
        ];

        foreach (Grade::ASSESSMENTS as $key => $config) {
            $messages['students.*.'.$key.'.max'] = $config['name'].' score must not be greater than '.$config['max_score'].'.';
        }

        return $messages;
    }
}
