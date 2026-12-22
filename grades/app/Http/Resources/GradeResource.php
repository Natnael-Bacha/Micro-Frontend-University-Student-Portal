<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GradeResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'course_id' => $this->course_id,
            'course_code' => $this->course_code,
            'course_title' => $this->course_title,
            'semester' => $this->semester,
            'student_id' => $this->student_id,
            'assessment' => $this->assessment,
            'score' => $this->score,
            'max_score' => $this->max_score,
            'letter_grade' => $this->letter_grade,
            'graded_by' => $this->graded_by,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
