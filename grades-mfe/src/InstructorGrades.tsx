import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from './api';

const GRADES_API_URL =
  import.meta.env.VITE_GRADES_API_URL || 'http://localhost:8002';
const COURSES_API_URL =
  import.meta.env.VITE_COURSES_API_URL || 'http://localhost:8001';

const ASSESSMENTS = [
  { key: 'mid_exam', label: 'Mid Exam', maxScore: 20 },
  { key: 'quiz', label: 'Quiz', maxScore: 10 },
  { key: 'project', label: 'Project', maxScore: 20 },
  { key: 'final_exam', label: 'Final Exam', maxScore: 50 },
] as const;

type AssessmentKey = (typeof ASSESSMENTS)[number]['key'];

type Course = {
  id: number;
  code: string;
  title: string;
  instructor_id: number;
};

type EnrolledStudent = {
  id: number;
  name: string;
  email: string | null;
};

type CourseGrade = {
  id: number;
  course_id: number;
  student_id: number;
  assessment: string;
  score: number;
  max_score: number;
  letter_grade: string;
};

type ScoreInputs = Record<number, Record<AssessmentKey, string>>;

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100/70 disabled:opacity-60';
const labelClass = 'grid gap-1.5 text-xs font-semibold text-slate-600';
const panelClass =
  'rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_36px_-20px_rgba(15,23,42,0.18)]';

const messageOf = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '?';

const emptyRow = (): Record<AssessmentKey, string> => ({
  mid_exam: '',
  quiz: '',
  project: '',
  final_exam: '',
});

const buildScoreInputs = (
  studentList: EnrolledStudent[],
  gradeList: CourseGrade[],
): ScoreInputs => {
  const inputs: ScoreInputs = {};

  for (const student of studentList) {
    const row = emptyRow();

    for (const assessment of ASSESSMENTS) {
      const grade = gradeList.find(
        (item) =>
          item.student_id === student.id && item.assessment === assessment.label,
      );
      row[assessment.key] = grade ? String(grade.score) : '';
    }

    inputs[student.id] = row;
  }

  return inputs;
};

const formatScore = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');

const isScoreInvalid = (raw: string, maxScore: number): boolean => {
  const trimmed = raw.trim();

  if (trimmed === '') {
    return false;
  }

  const value = Number(trimmed);

  return !Number.isFinite(value) || value < 0 || value > maxScore;
};

function Icon({ d, className = 'h-4 w-4' }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  check: 'M5 13l4 4L19 7',
  alert:
    'M12 9v4M12 17h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2ZM17 21v-8H7v8M7 3v5h8',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z',
  lock: 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z',
  lockOpen: 'M7 11V7a5 5 0 0 1 9.9-1M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z',
};

type InstructorGradesProps = {
  token: string;
  courses: Course[];
  onSaved: () => Promise<void> | void;
};

export default function InstructorGrades({
  token,
  courses,
  onSaved,
}: InstructorGradesProps) {
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [students, setStudents] = useState<EnrolledStudent[]>([]);
  const [grades, setGrades] = useState<CourseGrade[]>([]);
  const [scoreInputs, setScoreInputs] = useState<ScoreInputs>({});
  const [editing, setEditing] = useState(false);
  const [loadingCourse, setLoadingCourse] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (courses.length === 0) {
      setSelectedCourseId('');
      return;
    }

    if (
      !selectedCourseId ||
      !courses.some((course) => String(course.id) === selectedCourseId)
    ) {
      setSelectedCourseId(String(courses[0].id));
    }
  }, [courses, selectedCourseId]);

  const loadCourse = useCallback(
    async (courseId: string) => {
      if (!token || !courseId) {
        return;
      }

      setLoadingCourse(true);
      setError('');
      setNotice('');

      try {
        const [studentsResult, gradesResult] = await Promise.all([
          apiRequest<{ data: EnrolledStudent[] }>(
            COURSES_API_URL,
            `/api/courses/${courseId}/students`,
            token,
          ),
          apiRequest<CourseGrade[]>(
            GRADES_API_URL,
            `/api/courses/${courseId}/grades`,
            token,
          ),
        ]);

        setStudents(studentsResult.data.data);
        setGrades(gradesResult.data);
      } catch (loadError) {
        setStudents([]);
        setGrades([]);
        setError(messageOf(loadError, 'Unable to load the course roster.'));
      } finally {
        setLoadingCourse(false);
      }
    },
    [token],
  );

  useEffect(() => {
    if (!selectedCourseId) {
      setStudents([]);
      setGrades([]);
      setScoreInputs({});
      return;
    }

    setScoreInputs({});
    setEditing(false);
    void loadCourse(selectedCourseId);
  }, [selectedCourseId, loadCourse]);

  useEffect(() => {
    setScoreInputs(buildScoreInputs(students, grades));
  }, [students, grades]);

  const selectedCourse = courses.find(
    (course) => String(course.id) === selectedCourseId,
  );

  const totalFor = (studentId: number): number =>
    ASSESSMENTS.reduce((sum, assessment) => {
      const raw = (scoreInputs[studentId]?.[assessment.key] ?? '').trim();
      const value = Number(raw);
      return raw !== '' && Number.isFinite(value) ? sum + value : sum;
    }, 0);

  const enteredCount = students.filter((student) =>
    ASSESSMENTS.some(
      (assessment) =>
        (scoreInputs[student.id]?.[assessment.key] ?? '').trim() !== '',
    ),
  ).length;

  const hasInvalidScores = students.some((student) =>
    ASSESSMENTS.some((assessment) =>
      isScoreInvalid(
        scoreInputs[student.id]?.[assessment.key] ?? '',
        assessment.maxScore,
      ),
    ),
  );

  const changeScore = (
    studentId: number,
    assessmentKey: AssessmentKey,
    value: string,
  ) => {
    const assessment = ASSESSMENTS.find(
      (item) => item.key === assessmentKey,
    );

    if (!assessment) {
      return;
    }

    const trimmed = value.trim();

    if (trimmed !== '') {
      const numeric = Number(trimmed);
      const student = students.find((item) => item.id === studentId);

      if (!Number.isFinite(numeric) || numeric < 0) {
        setError(
          `${assessment.label} score for ${student?.name ?? 'this student'} must be between 0 and ${assessment.maxScore}.`,
        );
        return;
      }

      if (numeric > assessment.maxScore) {
        setError(
          `${assessment.label} score for ${student?.name ?? 'this student'} cannot be more than ${assessment.maxScore}.`,
        );
        return;
      }
    }

    setScoreInputs((current) => ({
      ...current,
      [studentId]: {
        ...(current[studentId] ?? emptyRow()),
        [assessmentKey]: trimmed,
      },
    }));
    setError('');
    setNotice('');
  };

  const countChanges = (): number => {
    let changed = 0;

    for (const student of students) {
      const row = scoreInputs[student.id] ?? emptyRow();

      for (const assessment of ASSESSMENTS) {
        const raw = (row[assessment.key] ?? '').trim();
        const existing = grades.find(
          (item) =>
            item.student_id === student.id &&
            item.assessment === assessment.label,
        );
        const current = raw === '' ? null : Number(raw);
        const original = existing ? existing.score : null;

        if (current === null && original === null) {
          continue;
        }

        if (
          current === null ||
          original === null ||
          Math.abs(current - original) > 0.0001
        ) {
          changed += 1;
        }
      }
    }

    return changed;
  };

  const startEditing = () => {
    setEditing(true);
    setError('');
    setNotice('');
  };

  const cancelEditing = () => {
    setScoreInputs(buildScoreInputs(students, grades));
    setEditing(false);
    setError('');
    setNotice('');
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');

    if (!editing || saving) {
      return;
    }

    if (!selectedCourseId) {
      setError('Select a course before saving grades.');
      return;
    }

    const payloadStudents: {
      student_id: number;
      mid_exam: number | null;
      quiz: number | null;
      project: number | null;
      final_exam: number | null;
    }[] = [];
    let entered = 0;

    for (const student of students) {
      const row = scoreInputs[student.id] ?? emptyRow();
      const entry = {
        student_id: student.id,
        mid_exam: null as number | null,
        quiz: null as number | null,
        project: null as number | null,
        final_exam: null as number | null,
      };
      let total = 0;

      for (const assessment of ASSESSMENTS) {
        const raw = (row[assessment.key] ?? '').trim();

        if (raw === '') {
          continue;
        }

        const value = Number(raw);

        if (!Number.isFinite(value) || value < 0 || value > assessment.maxScore) {
          setError(
            `${assessment.label} score for ${student.name} must be between 0 and ${assessment.maxScore}.`,
          );
          return;
        }

        entry[assessment.key] = value;
        total += value;
        entered += 1;
      }

      if (total > 100) {
        setError(`${student.name}'s total score cannot exceed 100.`);
        return;
      }

      payloadStudents.push(entry);
    }

    const changedCount = countChanges();

    if (entered === 0 && changedCount === 0) {
      setError('Enter at least one score before saving.');
      return;
    }

    if (changedCount === 0) {
      setNotice('No changes to save.');
      return;
    }

    setSaving(true);

    try {
      await apiRequest(GRADES_API_URL, `/api/courses/${selectedCourseId}/grades`, token, {
        method: 'PUT',
        body: JSON.stringify({ students: payloadStudents }),
      });

      await loadCourse(selectedCourseId);
      await onSaved();
      setEditing(false);
      setNotice(
        `Saved ${changedCount} ${changedCount === 1 ? 'score change' : 'score changes'}.`,
      );
    } catch (saveError) {
      setError(messageOf(saveError, 'Unable to save grades.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={`${panelClass} overflow-hidden`}>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
            <Icon d={ICONS.list} className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-ink">
              Course gradebook
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              Enter each student's Mid Exam (20), Quiz (10), Project (20) and
              Final Exam (50) scores for a total out of 100.
            </p>
          </div>
        </div>
        {selectedCourse ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            {selectedCourse.code}
          </span>
        ) : null}
      </div>

      <form className="space-y-6 px-6 py-6" onSubmit={save}>
        {error ? (
          <p
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <Icon d={ICONS.alert} className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        ) : null}
        {notice ? (
          <p
            role="status"
            className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
          >
            <Icon d={ICONS.check} className="mt-0.5 h-4 w-4 shrink-0" />
            {notice}
          </p>
        ) : null}

        {!loadingCourse && courses.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-200 px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Icon d={ICONS.users} className="h-5 w-5" />
            </span>
            <p className="text-sm font-medium text-slate-600">
              No courses are assigned to you yet.
            </p>
            <p className="text-xs text-muted">
              Once you are assigned a course, its enrolled students will appear
              here.
            </p>
          </div>
        ) : (
          <>
            <div className="grid items-start gap-4 md:grid-cols-2">
              <label className={labelClass}>
                Course
                <select
                  className={inputClass}
                  value={selectedCourseId}
                  onChange={(event) => setSelectedCourseId(event.target.value)}
                  disabled={loadingCourse || saving || editing || courses.length === 0}
                  required
                >
                  <option value="" disabled>
                    Select a course
                  </option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.code} - {course.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-1.5 text-xs font-semibold text-slate-600">
                Assessment breakdown
                <div className="flex flex-wrap gap-2">
                  {ASSESSMENTS.map((assessment) => (
                    <span
                      key={assessment.key}
                      className="inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700"
                    >
                      {assessment.label}
                      <span className="text-brand-500">
                        /{assessment.maxScore}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200/80">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-5 py-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Icon
                    d={editing ? ICONS.lockOpen : ICONS.lock}
                    className="h-4 w-4 text-slate-400"
                  />
                  Enrolled students
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal ${
                      editing
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {editing ? 'Editing enabled' : 'Editing locked'}
                  </span>
                </div>
                <span className="text-xs font-medium text-muted">
                  {enteredCount} of {students.length} students graded
                </span>
              </div>

              {loadingCourse ? (
                <p className="px-5 py-8 text-sm text-muted">
                  Loading enrolled students...
                </p>
              ) : students.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <Icon d={ICONS.users} className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-medium text-slate-600">
                    No students are enrolled in this course yet.
                  </p>
                  <p className="text-xs text-muted">
                    Students appear here once they enroll through the portal.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Student</th>
                        {ASSESSMENTS.map((assessment) => (
                          <th
                            key={assessment.key}
                            className="px-3 py-3 font-semibold"
                          >
                            {assessment.label}
                            <span className="ml-1 font-medium normal-case text-slate-400">
                              /{assessment.maxScore}
                            </span>
                          </th>
                        ))}
                        <th className="px-5 py-3 text-right font-semibold">
                          100%
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.map((student) => {
                        const row = scoreInputs[student.id] ?? emptyRow();
                        const total = totalFor(student.id);

                        return (
                          <tr
                            key={student.id}
                            className="transition hover:bg-slate-50/60"
                          >
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-[11px] font-bold text-brand-700 ring-1 ring-brand-100">
                                  {initialsOf(student.name)}
                                </span>
                                <div>
                                  <p className="font-semibold text-ink">
                                    {student.name}
                                  </p>
                                  <p className="text-xs text-muted">
                                    #{student.id}
                                    {student.email
                                      ? ` · ${student.email}`
                                      : ' · No email on file'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            {ASSESSMENTS.map((assessment) => {
                              const cellInvalid = isScoreInvalid(
                                row[assessment.key],
                                assessment.maxScore,
                              );

                              return (
                                <td key={assessment.key} className="px-3 py-4">
                                  <input
                                    className={`w-20 rounded-lg border bg-slate-50/70 px-2.5 py-1.5 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:bg-white focus:ring-4 disabled:opacity-60 ${
                                      cellInvalid
                                        ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-100'
                                        : 'border-slate-200 focus:border-brand-500 focus:ring-brand-100/70'
                                    }`}
                                    type="number"
                                    min="0"
                                    max={assessment.maxScore}
                                    step="0.01"
                                    aria-label={`${assessment.label} score for ${student.name}`}
                                    aria-invalid={cellInvalid}
                                    placeholder="—"
                                    value={row[assessment.key]}
                                    onChange={(event) =>
                                      changeScore(
                                        student.id,
                                        assessment.key,
                                        event.target.value,
                                      )
                                    }
                                    disabled={!editing || saving}
                                  />
                                </td>
                              );
                            })}
                            <td className="whitespace-nowrap px-5 py-4 text-right">
                              <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">
                                {formatScore(total)} / 100
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted">
                {editing
                  ? 'Leave an assessment blank if the student has no score for it.'
                  : 'Scores are locked to prevent accidental changes. Click Edit grades to unlock them.'}
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                {editing ? (
                  <>
                    <button
                      type="button"
                      onClick={cancelEditing}
                      disabled={saving}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        saving ||
                        loadingCourse ||
                        students.length === 0 ||
                        !selectedCourseId ||
                        hasInvalidScores
                      }
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
                    >
                      <Icon d={ICONS.save} className="h-4 w-4" />
                      {saving ? 'Saving...' : 'Save grades'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={startEditing}
                    disabled={
                      loadingCourse ||
                      saving ||
                      students.length === 0 ||
                      !selectedCourseId
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
                  >
                    <Icon d={ICONS.edit} className="h-4 w-4" />
                    Edit grades
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </form>
    </section>
  );
}
