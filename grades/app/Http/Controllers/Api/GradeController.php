<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\IndexGradeRequest;
use App\Http\Requests\SaveCourseGradesRequest;
use App\Http\Requests\StoreGradeRequest;
use App\Http\Requests\UpdateGradeRequest;
use App\Http\Resources\GradeResource;
use App\Models\Grade;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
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
            ->where($request->safe()->only(['course_id', 'student_id', 'semester', 'assessment']))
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

        $validated = $request->validated();
        $assessment = $validated['assessment'] ?? 'Final Exam';

        $grade = Grade::query()->create([
            ...$validated,
            'assessment' => $assessment,
            'max_score' => Grade::maxScoreFor($assessment) ?? 50,
            'course_code' => $course['code'],
            'course_title' => $course['title'],
            'semester' => $course['semester'],
            'graded_by' => $this->authUserId($request),
        ]);

        $this->notifyStudent($grade, 'grade_posted', 'Your grade for '.$grade->course_title.' has been posted.');

        return (new GradeResource($grade))->response()->setStatusCode(201);
    }

    public function courseGrades(Request $request, int $course): AnonymousResourceCollection
    {
        $courseData = $this->findCourseForPath($request, $course);

        $this->ensureTeaches($request, $courseData);

        $validated = $request->validate([
            'assessment' => ['sometimes', 'string', 'max:100'],
        ]);

        $grades = Grade::query()
            ->where('course_id', $course)
            ->when(
                isset($validated['assessment']),
                fn ($query) => $query->where('assessment', $validated['assessment']),
            )
            ->orderBy('assessment')
            ->orderBy('student_id')
            ->get();

        return GradeResource::collection($grades);
    }

    public function saveCourseGrades(SaveCourseGradesRequest $request, int $course): AnonymousResourceCollection
    {
        $courseData = $this->findCourseForPath($request, $course);

        $this->ensureTeaches($request, $courseData);

        $validated = $request->validated();
        $enrolledStudentIds = $this->enrolledStudentIds($request, $course);
        $submittedStudentIds = collect($validated['students'])
            ->map(fn (array $entry): int => (int) $entry['student_id'])
            ->all();

        if (array_diff($submittedStudentIds, $enrolledStudentIds) !== []) {
            throw ValidationException::withMessages([
                'students' => 'One or more students are not enrolled in this course.',
            ]);
        }

        foreach ($validated['students'] as $index => $student) {
            $total = 0.0;

            foreach (Grade::ASSESSMENTS as $key => $config) {
                $value = $student[$key] ?? null;

                if ($value !== null && $value !== '') {
                    $total += (float) $value;
                }
            }

            if ($total > 100) {
                throw ValidationException::withMessages([
                    'students.'.$index => 'The total score for a student cannot exceed 100.',
                ]);
            }
        }

        $gradedBy = $this->authUserId($request);

        $changed = DB::transaction(function () use ($validated, $course, $courseData, $gradedBy) {
            $changed = collect();

            foreach ($validated['students'] as $entry) {
                $studentId = (int) $entry['student_id'];

                foreach (Grade::ASSESSMENTS as $key => $config) {
                    if (! array_key_exists($key, $entry)) {
                        continue;
                    }

                    $value = $entry[$key];
                    $assessment = $config['name'];

                    if ($value === null || $value === '') {
                        Grade::query()
                            ->where('course_id', $course)
                            ->where('student_id', $studentId)
                            ->where('assessment', $assessment)
                            ->delete();

                        continue;
                    }

                    $grade = Grade::query()->updateOrCreate(
                        [
                            'course_id' => $course,
                            'student_id' => $studentId,
                            'assessment' => $assessment,
                        ],
                        [
                            'course_code' => $courseData['code'],
                            'course_title' => $courseData['title'],
                            'semester' => $courseData['semester'],
                            'score' => (float) $value,
                            'max_score' => $config['max_score'],
                            'graded_by' => $gradedBy,
                        ],
                    );

                    $type = $grade->wasRecentlyCreated
                        ? 'grade_posted'
                        : ($grade->wasChanged(['score', 'max_score']) ? 'grade_updated' : null);

                    if ($type !== null) {
                        $changed->push(['grade' => $grade, 'type' => $type]);
                    }
                }
            }

            return $changed;
        });

        foreach ($changed as $item) {
            $grade = $item['grade'];
            $type = $item['type'];

            if ($type === 'grade_posted') {
                $this->notifyStudent($grade, $type, 'Your grade for '.$grade->course_title.' ('.$grade->assessment.') has been posted.');
            } elseif ($type === 'grade_updated') {
                $this->notifyStudent($grade, $type, 'Your grade for '.$grade->course_title.' ('.$grade->assessment.') has been updated.');
            }
        }

        $grades = Grade::query()
            ->where('course_id', $course)
            ->whereIn('student_id', $submittedStudentIds)
            ->orderBy('student_id')
            ->get()
            ->sortBy(fn (Grade $grade): int => array_search($grade->assessment, Grade::assessmentNames(), true) ?: 0)
            ->values();

        return GradeResource::collection($grades);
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
     * @return array<string, mixed>
     */
    private function findCourseForPath(Request $request, int $courseId): array
    {
        $response = $this->getFromCourses($request, '/api/courses/'.$courseId);

        abort_if($response->notFound(), 404, 'Course not found.');
        abort_unless($response->successful(), 503, 'Courses service is unavailable.');

        return $response->json();
    }

    /**
     * @return list<int>
     */
    private function enrolledStudentIds(Request $request, int $courseId): array
    {
        $response = $this->getFromCourses($request, '/api/courses/'.$courseId.'/students');

        abort_unless($response->successful(), 503, 'Courses service is unavailable.');

        $students = $response->json('data');

        abort_unless(is_array($students), 502, 'Invalid courses service response.');

        return collect($students)
            ->pluck('id')
            ->map(fn (mixed $id): int => (int) $id)
            ->all();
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
