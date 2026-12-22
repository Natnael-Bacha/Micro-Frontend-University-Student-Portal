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

    public function students(Request $request, Course $course): JsonResponse
    {
        $authUser = $request->attributes->get('authUser');
        $role = (string) data_get($authUser, 'role', '');
        $userId = (int) data_get($authUser, 'id', 0);

        abort_unless(
            $role === 'admin' || $course->instructor_id === $userId,
            403,
            'You can only view students of courses you teach.',
        );

        $studentIds = $course->enrollments()
            ->orderBy('id')
            ->pluck('student_id')
            ->unique()
            ->values();

        if ($studentIds->isEmpty()) {
            return response()->json(['data' => []]);
        }

        $users = $this->lookupUsers($request, $studentIds->all());

        $students = $studentIds
            ->map(fn (int $id): array => [
                'id' => $id,
                'name' => is_string($users[$id]['name'] ?? null) ? $users[$id]['name'] : 'Student #'.$id,
                'email' => is_string($users[$id]['email'] ?? null) ? $users[$id]['email'] : null,
            ])
            ->values()
            ->all();

        return response()->json(['data' => $students]);
    }

    /**
     * @param  list<int>  $studentIds
     * @return array<int, array<string, mixed>>
     */
    private function lookupUsers(Request $request, array $studentIds): array
    {
        $url = config('services.auth.url');

        try {
            $response = Http::connectTimeout(3)
                ->timeout(5)
                ->acceptJson()
                ->withToken((string) $request->bearerToken())
                ->get(rtrim(is_string($url) ? $url : '', '/').'/api/users/lookup', [
                    'ids' => implode(',', $studentIds),
                ]);
        } catch (ConnectionException) {
            abort(503, 'Auth service is unavailable.');
        }

        abort_unless($response->successful(), 503, 'Auth service is unavailable.');

        $users = $response->json('users');

        if (! is_array($users)) {
            abort(502, 'Invalid auth service response.');
        }

        return collect($users)
            ->filter(fn (mixed $user): bool => is_array($user) && isset($user['id']))
            ->keyBy(fn (array $user): int => (int) $user['id'])
            ->all();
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
