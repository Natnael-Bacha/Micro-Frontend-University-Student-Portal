<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\EnrollmentResource;
use App\Models\Course;
use App\Models\Enrollment;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Http;

class EnrollmentController extends Controller
{
    public function store(Request $request, Course $course): JsonResponse
    {
        $studentId = (int) data_get($request->attributes->get('authUser'), 'id', 0);

        if (Enrollment::query()
            ->where('course_id', $course->id)
            ->where('student_id', $studentId)
            ->exists()) {
            return response()->json(['message' => 'You are already enrolled in this course.'], 422);
        }

        $enrollment = Enrollment::query()->create([
            'course_id' => $course->id,
            'student_id' => $studentId,
        ]);

        $this->notifyStudent($course, $studentId);

        return (new EnrollmentResource($enrollment->load('course')))
            ->response()
            ->setStatusCode(201);
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $studentId = (int) data_get($request->attributes->get('authUser'), 'id', 0);

        $enrollments = Enrollment::query()
            ->with('course')
            ->where('student_id', $studentId)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        return EnrollmentResource::collection($enrollments);
    }

    private function notifyStudent(Course $course, int $studentId): void
    {
        $url = config('services.notification.url');

        try {
            Http::connectTimeout(3)
                ->timeout(5)
                ->post(rtrim(is_string($url) ? $url : '', '/').'/api/notify', [
                    'type' => 'course_enrolled',
                    'recipient_id' => $studentId,
                    'course_id' => $course->id,
                    'course_code' => $course->code,
                    'message' => 'You enrolled in '.$course->title.'.',
                ]);
        } catch (ConnectionException) {
        }
    }
}
