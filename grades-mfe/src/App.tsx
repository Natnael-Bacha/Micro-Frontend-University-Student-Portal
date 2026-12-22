import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './api';
import InstructorGrades from './InstructorGrades';
import './theme.css';

const GRADES_API_URL =
  import.meta.env.VITE_GRADES_API_URL || 'http://localhost:8002';
const COURSES_API_URL =
  import.meta.env.VITE_COURSES_API_URL || 'http://localhost:8001';

type Grade = {
  id: number;
  course_id: number;
  course_code: string;
  course_title: string;
  semester: string;
  student_id: number;
  assessment: string;
  score: number;
  max_score: number;
  letter_grade: string;
};

type Course = {
  id: number;
  code: string;
  title: string;
  instructor_id: number;
};

type CourseResultRow = {
  course_id: number;
  course_code: string;
  course_title: string;
  semester: string;
  scores: Record<string, number>;
  total: number;
};

const ASSESSMENTS = [
  { label: 'Mid Exam', maxScore: 20 },
  { label: 'Quiz', maxScore: 10 },
  { label: 'Project', maxScore: 20 },
  { label: 'Final Exam', maxScore: 50 },
] as const;

const formatScore = (value: number): string =>
  Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');

const panelClass =
  'rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_36px_-20px_rgba(15,23,42,0.18)]';

const displayRole = (role: string): string =>
  role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Loading';

const messageOf = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

const letterFor = (score: number): string => {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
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
  award:
    'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM8.5 13.5 7 22l5-3 5 3-1.5-8.5',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5ZM4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  refresh: 'M20.5 12a8.5 8.5 0 1 1-2.5-6M20.5 3.5V9h-5.5',
  check: 'M5 13l4 4L19 7',
  alert:
    'M12 9v4M12 17h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
};

export default function App({ token }: { token: string }) {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [role, setRole] = useState('');
  const [userId, setUserId] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const canManage = role === 'instructor' || role === 'admin';
  const isStudent = role === 'student';

  const totalsByResult = new Map<string, number>();
  for (const grade of grades) {
    const key = `${grade.course_id}:${grade.student_id}`;
    totalsByResult.set(key, (totalsByResult.get(key) ?? 0) + grade.score);
  }
  const resultTotals = Array.from(totalsByResult.values());
  const averageScore = resultTotals.length
    ? resultTotals.reduce((sum, total) => sum + total, 0) /
      resultTotals.length
    : 0;
  const highestScore = resultTotals.length ? Math.max(...resultTotals) : 0;
  const gradedCourses = new Set(grades.map((grade) => grade.course_id)).size;
  const gradedStudents = new Set(grades.map((grade) => grade.student_id)).size;

  const courseRows: CourseResultRow[] = [];
  const rowsByCourse = new Map<number, CourseResultRow>();
  for (const grade of grades) {
    let row = rowsByCourse.get(grade.course_id);
    if (!row) {
      row = {
        course_id: grade.course_id,
        course_code: grade.course_code,
        course_title: grade.course_title,
        semester: grade.semester,
        scores: {},
        total: 0,
      };
      rowsByCourse.set(grade.course_id, row);
      courseRows.push(row);
    }
    row.scores[grade.assessment] = grade.score;
    row.total += grade.score;
  }

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      setError('Missing token. Open Grades from the portal shell.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await apiRequest<Grade[]>(
        GRADES_API_URL,
        '/api/grades',
        token,
      );

      setGrades(result.data);
      setRole(result.role ?? '');
      setUserId(result.userId);

      if (result.role === 'instructor' || result.role === 'admin') {
        const catalogue = await apiRequest<Course[]>(
          COURSES_API_URL,
          '/api/courses',
          token,
        );
        setCourses(
          result.role === 'admin'
            ? catalogue.data
            : catalogue.data.filter(
                (course) => course.instructor_id === result.userId,
              ),
        );
      }
    } catch (loadError) {
      setError(messageOf(loadError, 'Unable to load grades'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
            Grades micro-frontend
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-ink">
            Grades
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {canManage
              ? 'Enter and update student scores by course and assessment.'
              : 'See the results of your courses.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isStudent && userId ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
              Student ID: {userId}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            {displayRole(role)}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
          >
            <Icon
              d={ICONS.refresh}
              className={`h-4 w-4 text-slate-500 ${loading ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
        </div>
      </header>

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

      <section className="grid gap-4 lg:grid-cols-3">
        <article className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-5 text-white shadow-lg shadow-brand-600/20">
          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-8 h-36 w-36 rounded-full bg-white/5 blur-xl" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <Icon d={ICONS.award} className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">
                  {isStudent ? 'Average score' : 'Average total'}
                </p>
                <p className="text-xs text-white/75">
                  {isStudent ? 'Overall performance' : 'Recorded results'}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
              {displayRole(role)}
            </span>
          </div>
          <div className="relative mt-6 flex items-center gap-3">
            <p className="text-3xl font-bold tracking-tight">
              {loading ? '—' : `${averageScore.toFixed(1)}%`}
            </p>
            {!loading && resultTotals.length > 0 ? (
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                {isStudent
                  ? `Grade ${letterFor(averageScore)}`
                  : `${highestScore.toFixed(1)}% high`}
              </span>
            ) : null}
          </div>
          <div className="relative mt-5 flex items-center justify-between border-t border-white/15 pt-3.5 text-xs font-medium text-white/85">
            <span>
              Across {resultTotals.length}{' '}
              {resultTotals.length === 1 ? 'result' : 'results'} on record
            </span>
            <Icon d={ICONS.arrow} className="h-4 w-4" />
          </div>
        </article>

        <article className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Icon d={ICONS.chart} className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">Highest score</p>
              <p className="text-xs text-muted">Best performance so far</p>
            </div>
          </div>
          <p className="mt-6 text-3xl font-bold tracking-tight text-ink">
            {loading || resultTotals.length === 0
              ? '—'
              : `${formatScore(highestScore)}%`}
          </p>
          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs font-medium text-muted">
            <span>
              {isStudent
                ? `${gradedCourses} ${gradedCourses === 1 ? 'course' : 'courses'} graded`
                : `${gradedStudents} ${gradedStudents === 1 ? 'student' : 'students'} graded`}
            </span>
            <Icon d={ICONS.arrow} className="h-4 w-4 text-brand-600" />
          </div>
        </article>

        <article className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Icon
                d={isStudent ? ICONS.book : ICONS.users}
                className="h-5 w-5"
              />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">
                {isStudent ? 'Courses graded' : 'Students graded'}
              </p>
              <p className="text-xs text-muted">
                {isStudent ? 'Results released' : 'Unique student records'}
              </p>
            </div>
          </div>
          <p className="mt-6 text-3xl font-bold tracking-tight text-ink">
            {loading ? '—' : isStudent ? gradedCourses : gradedStudents}
          </p>
          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs font-medium text-muted">
            <span>Synced with the Grades service</span>
            <Icon d={ICONS.arrow} className="h-4 w-4 text-brand-600" />
          </div>
        </article>
      </section>

      {canManage ? (
        <InstructorGrades token={token} courses={courses} onSaved={load} />
      ) : (
        <section className={`${panelClass} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-5">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-ink">
                My grades
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {courseRows.length}{' '}
                {courseRows.length === 1 ? 'course result' : 'course results'}{' '}
                on record
              </p>
            </div>
          </div>

          {loading && courseRows.length === 0 ? (
            <p className="px-6 py-8 text-sm text-muted">Loading grades...</p>
          ) : null}

          {!loading && !error && courseRows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Icon d={ICONS.award} className="h-5 w-5" />
              </span>
              <p className="text-sm font-medium text-slate-600">
                None of your grades have been posted yet.
              </p>
              <p className="text-xs text-muted">
                Check back after your instructor posts results.
              </p>
            </div>
          ) : null}

          {courseRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Course</th>
                    <th className="px-6 py-3 font-semibold">Semester</th>
                    {ASSESSMENTS.map((assessment) => (
                      <th key={assessment.label} className="px-4 py-3 font-semibold">
                        {assessment.label}
                        <span className="ml-1 font-medium normal-case text-slate-400">
                          /{assessment.maxScore}
                        </span>
                      </th>
                    ))}
                    <th className="px-6 py-3 text-right font-semibold">100%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {courseRows.map((row) => (
                    <tr
                      key={row.course_id}
                      className="transition hover:bg-slate-50/60"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-[11px] font-bold uppercase text-brand-700 ring-1 ring-brand-100">
                            {row.course_code.slice(0, 2)}
                          </span>
                          <div>
                            <p className="font-semibold text-ink">
                              {row.course_code}
                            </p>
                            <p className="text-xs text-muted">
                              {row.course_title}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-muted">
                        {row.semester}
                      </td>
                      {ASSESSMENTS.map((assessment) => (
                        <td
                          key={assessment.label}
                          className="whitespace-nowrap px-4 py-4 text-ink"
                        >
                          {row.scores[assessment.label] !== undefined ? (
                            <span className="font-semibold">
                              {formatScore(row.scores[assessment.label])}
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                      ))}
                      <td className="whitespace-nowrap px-6 py-4 text-right">
                        <span className="inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">
                          {formatScore(row.total)} / 100
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      )}
    </section>
  );
}
