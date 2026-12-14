<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EnrollmentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'course_id' => $this->course_id,
            'student_id' => $this->student_id,
            'course' => $this->whenLoaded('course', fn (): CourseResource => new CourseResource($this->course)),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
