import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from './api';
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
  score: number;
  letter_grade: string;
};

type Course = {
  id: number;
  code: string;
  title: string;
  instructor_id: number;
};

type GradeForm = {
  course_id: string;
  student_id: string;
  score: string;
};

const emptyForm = (): GradeForm => ({
  course_id: '',
  student_id: '',
  score: '',
});

const inputClass =
  'rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

const displayRole = (role: string): string =>
  role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Loading';

const messageOf = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

export default function App({ token }: { token: string }) {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [role, setRole] = useState('');
  const [userId, setUserId] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<GradeForm>(emptyForm);
  const [courseFilter, setCourseFilter] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editScore, setEditScore] = useState('');

  const canManage = role === 'instructor' || role === 'admin';
  const isStudent = role === 'student';
  const visibleGrades = courseFilter
    ? grades.filter((grade) => String(grade.course_id) === courseFilter)
    : grades;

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

  const submit = async (
    path: string,
    options: { method: string; body?: string },
    success: string,
  ): Promise<boolean> => {
    setBusy(true);
    setError('');
    setNotice('');

    try {
      await apiRequest(GRADES_API_URL, path, token, options);
      await load();
      setNotice(success);
      return true;
    } catch (submitError) {
      setError(messageOf(submitError, 'Unable to save the grade'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const postGrade = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const posted = await submit(
      '/api/grades',
      {
        method: 'POST',
        body: JSON.stringify({
          course_id: Number(form.course_id),
          student_id: Number(form.student_id),
          score: Number(form.score),
        }),
      },
      'Grade posted.',
    );

    if (posted) {
      setForm({ ...emptyForm(), course_id: form.course_id });
    }
  };

  const startEdit = (grade: Grade) => {
    setEditingId(grade.id);
    setEditScore(String(grade.score));
    setError('');
    setNotice('');
  };

  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const saved = await submit(
      `/api/grades/${editingId}`,
      { method: 'PUT', body: JSON.stringify({ score: Number(editScore) }) },
      'Grade updated.',
    );

    if (saved) {
      setEditingId(null);
    }
  };

  const removeGrade = async (grade: Grade) => {
    if (
      !window.confirm(
        `Delete the ${grade.course_code} grade of student #${grade.student_id}?`,
      )
    ) {
      return;
    }

    await submit(
      `/api/grades/${grade.id}`,
      { method: 'DELETE' },
      'Grade deleted.',
    );
  };

  return (
    <section className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
            Grades micro-frontend
          </p>
          <h1 className="mt-1 text-3xl font-bold text-ink">Grades</h1>
          <p className="mt-1 text-sm text-muted">
            {canManage
              ? 'Enter and edit student grades.'
              : 'See the results of your courses.'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isStudent && userId ? (
            <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
              Student ID: {userId}
            </span>
          ) : null}
          <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
            {displayRole(role)}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || busy}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Refresh
          </button>
        </div>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          {notice}
        </p>
      ) : null}

      {canManage ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">Post a grade</h2>
          <form
            className="mt-4 grid items-start gap-4 md:grid-cols-3"
            onSubmit={postGrade}
          >
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Course
              <select
                className={inputClass}
                value={form.course_id}
                onChange={(event) =>
                  setForm({ ...form, course_id: event.target.value })
                }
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
              {!loading && courses.length === 0 ? (
                <span className="text-xs font-normal text-amber-700">
                  No courses to grade yet.
                </span>
              ) : null}
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Student ID
              <input
                className={inputClass}
                type="number"
                min="1"
                value={form.student_id}
                onChange={(event) =>
                  setForm({ ...form, student_id: event.target.value })
                }
                required
              />
              <span className="text-xs font-normal text-muted">
                Students see their ID on their own Grades page.
              </span>
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Score (0-100)
              <input
                className={inputClass}
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.score}
                onChange={(event) =>
                  setForm({ ...form, score: event.target.value })
                }
                required
              />
            </label>
            <div>
              <button
                type="submit"
                disabled={busy || courses.length === 0}
                className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
              >
                {busy ? 'Saving...' : 'Post grade'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {canManage ? 'Posted grades' : 'My grades'}
            </h2>
            <p className="text-xs text-muted">
              {visibleGrades.length}{' '}
              {visibleGrades.length === 1 ? 'grade' : 'grades'}
            </p>
          </div>
          {canManage ? (
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              Course
              <select
                className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                value={courseFilter}
                onChange={(event) => setCourseFilter(event.target.value)}
              >
                <option value="">All courses</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        {loading && grades.length === 0 ? (
          <p className="px-6 py-5 text-sm text-muted">Loading grades...</p>
        ) : null}

        {!loading && !error && visibleGrades.length === 0 ? (
          <p className="px-6 py-5 text-sm text-muted">
            {isStudent
              ? 'None of your grades have been posted yet.'
              : 'No grades posted yet.'}
          </p>
        ) : null}

        {visibleGrades.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-6 py-3 font-semibold">Course</th>
                  <th className="px-6 py-3 font-semibold">Semester</th>
                  {canManage ? (
                    <th className="px-6 py-3 font-semibold">Student ID</th>
                  ) : null}
                  <th className="px-6 py-3 font-semibold">Score</th>
                  <th className="px-6 py-3 font-semibold">Grade</th>
                  {canManage ? (
                    <th className="px-6 py-3 font-semibold">Actions</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleGrades.map((grade) => (
                  <tr key={grade.id}>
                    <td className="px-6 py-4">
                      <p className="font-medium text-ink">{grade.course_code}</p>
                      <p className="text-xs text-muted">{grade.course_title}</p>
                    </td>
                    <td className="px-6 py-4 text-muted">{grade.semester}</td>
                    {canManage ? (
                      <td className="px-6 py-4 text-muted">
                        {grade.student_id}
                      </td>
                    ) : null}
                    <td className="px-6 py-4 text-ink">
                      {editingId === grade.id ? (
                        <form id={`edit-grade-${grade.id}`} onSubmit={saveEdit}>
                          <input
                            className="w-24 rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            aria-label="New score"
                            value={editScore}
                            onChange={(event) =>
                              setEditScore(event.target.value)
                            }
                            autoFocus
                            required
                          />
                        </form>
                      ) : (
                        grade.score
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                        {grade.letter_grade}
                      </span>
                    </td>
                    {canManage ? (
                      <td className="px-6 py-4">
                        <div className="flex gap-2">
                          {editingId === grade.id ? (
                            <>
                              <button
                                key="save"
                                type="submit"
                                form={`edit-grade-${grade.id}`}
                                disabled={busy}
                                className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
                              >
                                Save
                              </button>
                              <button
                                key="cancel"
                                type="button"
                                onClick={() => setEditingId(null)}
                                disabled={busy}
                                className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-60"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                key="edit"
                                type="button"
                                onClick={() => startEdit(grade)}
                                disabled={busy}
                                className="rounded-lg bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-200 disabled:opacity-60"
                              >
                                Edit
                              </button>
                              <button
                                key="delete"
                                type="button"
                                onClick={() => void removeGrade(grade)}
                                disabled={busy}
                                className="rounded-lg bg-rose-100 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-200 disabled:opacity-60"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </section>
  );
}
