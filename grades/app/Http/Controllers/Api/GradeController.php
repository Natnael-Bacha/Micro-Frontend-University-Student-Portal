<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\IndexGradeRequest;
use App\Http\Requests\StoreGradeRequest;
use App\Http\Requests\UpdateGradeRequest;
use App\Http\Resources\GradeResource;
use App\Models\Grade;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class GradeController extends Controller
{
    /**
     * Students get their own grades, instructors the grades of the courses they teach, admins every grade.
     */
    public function index(IndexGradeRequest $request): AnonymousResourceCollection
    {
        $grades = Grade::query()
            ->where($request->safe()->only(['course_id', 'student_id', 'semester']))
            ->orderBy('course_code')
            ->orderBy('student_id');

        match ($this->authUserRole($request)) {
            'admin' => null,
            'instructor' => $grades->whereIn('course_id', $this->taughtCourseIds($request)),
            default => $grades->where('student_id', $this->authUserId($request)),
        };

        return GradeResource::collection($grades->get());
    }

    public function store(StoreGradeRequest $request): JsonResponse
    {
        $course = $this->findCourse($request, $request->integer('course_id'));

        $this->ensureTeaches($request, $course);

        $grade = Grade::query()->create([
            ...$request->validated(),
            'course_code' => $course['code'],
            'course_title' => $course['title'],
            'semester' => $course['semester'],
            'graded_by' => $this->authUserId($request),
        ]);

        $this->notifyStudent($grade, 'grade_posted', 'Your grade for '.$grade->course_title.' has been posted.');

        return (new GradeResource($grade))->response()->setStatusCode(201);
    }

    public function update(UpdateGradeRequest $request, Grade $grade): GradeResource
    {
        $this->ensureCanChange($request, $grade);

        $grade->update([
            ...$request->validated(),
            'graded_by' => $this->authUserId($request),
        ]);

        if ($grade->wasChanged('score')) {
            $this->notifyStudent($grade, 'grade_updated', 'Your grade for '.$grade->course_title.' has been updated.');
        }

        return new GradeResource($grade);
    }

    public function destroy(Request $request, Grade $grade): JsonResponse
    {
        $this->ensureCanChange($request, $grade);

        $grade->delete();

        return response()->json(['message' => 'Grade deleted successfully.']);
    }

    private function ensureCanChange(Request $request, Grade $grade): void
    {
        if ($this->authUserRole($request) !== 'admin') {
            $this->ensureTeaches($request, $this->findCourse($request, $grade->course_id));
        }
    }

    /**
     * @param  array<string, mixed>  $course
     */
    private function ensureTeaches(Request $request, array $course): void
    {
        abort_unless(
            $this->authUserRole($request) === 'admin' || $course['instructor_id'] === $this->authUserId($request),
            403,
            'You can only grade courses you teach.',
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function findCourse(Request $request, int $courseId): array
    {
        $response = $this->getFromCourses($request, '/api/courses/'.$courseId);

        if ($response->notFound()) {
            throw ValidationException::withMessages(['course_id' => 'The selected course does not exist.']);
        }

        abort_unless($response->successful(), 503, 'Courses service is unavailable.');

        return $response->json();
    }

    /**
     * @return list<int>
     */
    private function taughtCourseIds(Request $request): array
    {
        $response = $this->getFromCourses($request, '/api/courses');

        abort_unless($response->successful(), 503, 'Courses service is unavailable.');

        return $response->collect()
            ->where('instructor_id', $this->authUserId($request))
            ->pluck('id')
            ->all();
    }

    private function getFromCourses(Request $request, string $path): Response
    {
        try {
            return Http::connectTimeout(3)
                ->timeout(5)
                ->acceptJson()
                ->withToken((string) $request->bearerToken())
                ->get($this->serviceUrl('courses', $path));
        } catch (ConnectionException) {
            abort(503, 'Courses service is unavailable.');
        }
    }

    private function notifyStudent(Grade $grade, string $type, string $message): void
    {
        try {
            Http::connectTimeout(3)
                ->timeout(5)
                ->post($this->serviceUrl('notification', '/api/notify'), [
                    'type' => $type,
                    'recipient_id' => $grade->student_id,
                    'course_id' => $grade->course_id,
                    'course_code' => $grade->course_code,
                    'message' => $message,
                ]);
        } catch (ConnectionException) {
        }
    }

    private function authUserId(Request $request): int
    {
        return (int) data_get($request->attributes->get('authUser'), 'id', 0);
    }

    private function authUserRole(Request $request): string
    {
        return (string) data_get($request->attributes->get('authUser'), 'role', '');
    }

    private function serviceUrl(string $service, string $path): string
    {
        $url = config('services.'.$service.'.url');

        return rtrim(is_string($url) ? $url : '', '/').$path;
    }
}
