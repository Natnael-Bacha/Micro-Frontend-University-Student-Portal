import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from './api';
import {
  COURSE_FEE_CURRENCY,
  courseFee,
  paymentProvider,
} from './payments';
import './theme.css';

const COURSES_API_URL =
  import.meta.env.VITE_COURSES_API_URL || 'http://localhost:8001';
const AUTH_SERVICE_URL =
  import.meta.env.VITE_AUTH_SERVICE_URL || 'http://localhost:8004';

type Course = {
  id: number;
  code: string;
  title: string;
  description: string;
  credit_hours: number;
  semester: string;
  instructor_id: number;
};

type Enrollment = {
  id: number;
  course_id: number;
  student_id: number;
  course: Course;
};

type DirectoryUser = {
  id: number;
  name: string;
  email: string;
  role: 'student' | 'instructor' | 'admin';
};

type Instructor = {
  id: number;
  name: string;
  email: string;
};

type CourseForm = {
  code: string;
  title: string;
  description: string;
  credit_hours: string;
  semester: string;
  instructor_id: string;
};

const emptyForm = (): CourseForm => ({
  code: '',
  title: '',
  description: '',
  credit_hours: '3',
  semester: '2026-1',
  instructor_id: '',
});

const toForm = (course: Course): CourseForm => ({
  code: course.code,
  title: course.title,
  description: course.description,
  credit_hours: String(course.credit_hours),
  semester: course.semester,
  instructor_id: String(course.instructor_id),
});

const toPayload = (form: CourseForm) => ({
  code: form.code.trim(),
  title: form.title.trim(),
  description: form.description.trim(),
  credit_hours: Number(form.credit_hours),
  semester: form.semester.trim(),
  instructor_id: Number(form.instructor_id),
});

const displayRole = (role: string): string =>
  role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Loading';

export default function App({ token }: { token: string }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [myCourses, setMyCourses] = useState<Enrollment[]>([]);
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [role, setRole] = useState('');
  const [userId, setUserId] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<CourseForm>(emptyForm);
  const [editing, setEditing] = useState<Course | null>(null);
  const [editForm, setEditForm] = useState<CourseForm>(emptyForm);
  const [enrollTarget, setEnrollTarget] = useState<Course | null>(null);

  const canManage = role === 'instructor' || role === 'admin';
  const isStudent = role === 'student';
  const enrolledCourseIds = new Set(
    myCourses.map((enrollment) => enrollment.course_id),
  );
  const instructorName = (instructorId: number): string =>
    instructors.find((instructor) => instructor.id === instructorId)?.name ??
    `Instructor #${instructorId}`;

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      setError('Missing token. Open Courses from the portal shell.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await apiRequest<Course[]>(
        COURSES_API_URL,
        '/api/courses',
        token,
      );

      setCourses(result.data);

      let resolvedRole = result.role ?? '';
      let resolvedUserId = result.userId;

      if (!resolvedRole || !resolvedUserId) {
        const session = await apiRequest<{
          user: { id: number; role: string };
        }>(AUTH_SERVICE_URL, '/api/me', token);
        resolvedRole = session.data.user.role;
        resolvedUserId = session.data.user.id;
      }

      setRole(resolvedRole);
      setUserId(resolvedUserId);

      if (resolvedRole === 'admin') {
        try {
          const directory = await apiRequest<{ users: DirectoryUser[] }>(
            AUTH_SERVICE_URL,
            '/api/admin/users',
            token,
          );
          setInstructors(
            directory.data.users
              .filter((user) => user.role === 'instructor')
              .map((user) => ({
                id: user.id,
                name: user.name,
                email: user.email,
              })),
          );
        } catch (directoryError) {
          setInstructors([]);
          setError(
            directoryError instanceof Error
              ? `Unable to load instructors: ${directoryError.message}`
              : 'Unable to load instructors',
          );
        }
      } else {
        setInstructors([]);
      }

      if (resolvedRole === 'student') {
        const enrollments = await apiRequest<Enrollment[]>(
          COURSES_API_URL,
          '/api/my-courses',
          token,
        );
        setMyCourses(enrollments.data);
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Unable to load courses',
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const openEnrollment = (course: Course) => {
    setEnrollTarget(course);
    setError('');
    setNotice('');
  };

  const confirmEnrollment = async () => {
    if (!enrollTarget) {
      return;
    }

    setEnrolling(true);
    setError('');
    setNotice('');

    try {
      const receipt = await paymentProvider.pay({
        courseId: enrollTarget.id,
        studentId: userId ?? 0,
        amount: courseFee(enrollTarget.credit_hours),
        currency: COURSE_FEE_CURRENCY,
        description: `${enrollTarget.code} - ${enrollTarget.title}`,
      });

      await apiRequest(
        COURSES_API_URL,
        `/api/courses/${enrollTarget.id}/enroll`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            payment_provider: receipt.provider,
            payment_reference: receipt.reference,
          }),
        },
      );

      setNotice(
        `Enrolled in ${enrollTarget.code}. Payment reference: ${receipt.reference}.`,
      );
      setEnrollTarget(null);
      await load();
    } catch (enrollError) {
      setError(
        enrollError instanceof Error
          ? enrollError.message
          : 'Unable to enroll in this course',
      );
    } finally {
      setEnrolling(false);
    }
  };

  const createCourse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const payload = toPayload({
        ...form,
        instructor_id:
          role === 'instructor' && userId
            ? String(userId)
            : form.instructor_id,
      });

      await apiRequest(COURSES_API_URL, '/api/courses', token, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNotice('Course created.');
      setForm(emptyForm());
      await load();
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : 'Unable to create course',
      );
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (course: Course) => {
    setEditing(course);
    setEditForm(toForm(course));
    setError('');
    setNotice('');
  };

  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!editing) {
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');

    try {
      await apiRequest(
        COURSES_API_URL,
        `/api/courses/${editing.id}`,
        token,
        {
          method: 'PUT',
          body: JSON.stringify(toPayload(editForm)),
        },
      );
      setNotice('Course updated.');
      setEditing(null);
      await load();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : 'Unable to update course',
      );
    } finally {
      setBusy(false);
    }
  };

  const removeCourse = async (course: Course) => {
    if (!window.confirm(`Delete ${course.code} - ${course.title}?`)) {
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');

    try {
      await apiRequest(COURSES_API_URL, `/api/courses/${course.id}`, token, {
        method: 'DELETE',
      });
      setNotice('Course deleted.');
      if (editing?.id === course.id) {
        setEditing(null);
      }
      await load();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'Unable to delete course',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
            Courses micro-frontend
          </p>
          <h1 className="mt-1 text-3xl font-bold text-ink">Courses</h1>
          <p className="mt-1 text-sm text-muted">
            Browse the catalogue and manage enrollment.
          </p>
        </div>
        <div className="flex items-center gap-3">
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
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </p>
      ) : null}

      {canManage ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-ink">Create course</h2>
          <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={createCourse}>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Code
              <input
                className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                value={form.code}
                onChange={(event) =>
                  setForm({ ...form, code: event.target.value })
                }
                required
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Title
              <input
                className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                value={form.title}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
                required
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700 md:col-span-2">
              Description
              <textarea
                className="min-h-24 rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
                required
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Credit hours
              <input
                className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                type="number"
                min="1"
                max="12"
                value={form.credit_hours}
                onChange={(event) =>
                  setForm({ ...form, credit_hours: event.target.value })
                }
                required
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Semester
              <input
                className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                value={form.semester}
                onChange={(event) =>
                  setForm({ ...form, semester: event.target.value })
                }
                required
              />
            </label>
            {role === 'admin' ? (
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                Instructor
                <select
                  className="rounded-xl border border-slate-300 px-3 py-2.5 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                  value={form.instructor_id}
                  onChange={(event) =>
                    setForm({ ...form, instructor_id: event.target.value })
                  }
                  required
                >
                  <option value="" disabled>
                    Select an instructor
                  </option>
                  {instructors.map((instructor) => (
                    <option key={instructor.id} value={instructor.id}>
                      {instructor.name} ({instructor.email})
                    </option>
                  ))}
                </select>
                {instructors.length === 0 ? (
                  <span className="text-xs font-normal text-amber-700">
                    No registered instructors yet. Register one from the admin
                    Users page first.
                  </span>
                ) : null}
              </label>
            ) : null}
            <div className="flex items-end">
              <button
                type="submit"
                disabled={busy || (role === 'admin' && instructors.length === 0)}
                className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
              >
                {busy ? 'Saving...' : 'Create course'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {isStudent ? (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-ink">My courses</h2>
            <span className="text-xs font-medium text-muted">
              {myCourses.length} enrolled
            </span>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {myCourses.map((enrollment) => (
              <article
                key={enrollment.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                  {enrollment.course.code}
                </p>
                <h3 className="mt-1 font-semibold text-ink">
                  {enrollment.course.title}
                </h3>
                <p className="mt-2 text-sm text-muted">{enrollment.course.semester}</p>
              </article>
            ))}
          </div>
          {myCourses.length === 0 && !loading ? (
            <p className="mt-3 rounded-xl border border-slate-200 bg-white p-5 text-sm text-muted">
              You are not enrolled in any courses yet.
            </p>
          ) : null}
        </section>
      ) : null}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-ink">Available courses</h2>
          <span className="text-xs font-medium text-muted">
            {courses.length} courses
          </span>
        </div>

        {loading ? (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-muted">
            Loading courses...
          </p>
        ) : null}

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <article
              key={course.id}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                    {course.code}
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-ink">
                    {course.title}
                  </h3>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  {course.credit_hours} cr
                </span>
              </div>

              <p className="mt-3 flex-1 text-sm text-muted">{course.description}</p>
              <p className="mt-3 text-xs text-slate-500">
                {course.semester} &middot; {instructorName(course.instructor_id)}
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {isStudent ? (
                  enrolledCourseIds.has(course.id) ? (
                    <span className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
                      Enrolled
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEnrollment(course)}
                      disabled={busy}
                      className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      Enroll now
                    </button>
                  )
                ) : null}
                {canManage ? (
                  <>
                    <button
                      type="button"
                      onClick={() => startEdit(course)}
                      className="rounded-lg bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-200"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeCourse(course)}
                      disabled={busy}
                      className="rounded-lg bg-rose-100 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-200 disabled:opacity-60"
                    >
                      Delete
                    </button>
                  </>
                ) : null}
              </div>

              {editing?.id === course.id ? (
                <form
                  className="mt-5 grid gap-3 border-t border-slate-200 pt-5"
                  onSubmit={saveEdit}
                >
                  <label className="grid gap-1 text-sm font-medium text-slate-700">
                    Code
                    <input
                      className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      value={editForm.code}
                      onChange={(event) =>
                        setEditForm({ ...editForm, code: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label className="grid gap-1 text-sm font-medium text-slate-700">
                    Title
                    <input
                      className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      value={editForm.title}
                      onChange={(event) =>
                        setEditForm({ ...editForm, title: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label className="grid gap-1 text-sm font-medium text-slate-700">
                    Description
                    <textarea
                      className="min-h-20 rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      value={editForm.description}
                      onChange={(event) =>
                        setEditForm({
                          ...editForm,
                          description: event.target.value,
                        })
                      }
                      required
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="grid gap-1 text-sm font-medium text-slate-700">
                      Credit hours
                      <input
                        className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        type="number"
                        min="1"
                        max="12"
                        value={editForm.credit_hours}
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            credit_hours: event.target.value,
                          })
                        }
                        required
                      />
                    </label>
                    <label className="grid gap-1 text-sm font-medium text-slate-700">
                      Semester
                      <input
                        className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        value={editForm.semester}
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            semester: event.target.value,
                          })
                        }
                        required
                      />
                    </label>
                  </div>
                  <label className="grid gap-1 text-sm font-medium text-slate-700">
                    Instructor
                    {role === 'admin' ? (
                      <select
                        className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        value={editForm.instructor_id}
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            instructor_id: event.target.value,
                          })
                        }
                        required
                      >
                        {instructors.some(
                          (instructor) =>
                            String(instructor.id) === editForm.instructor_id,
                        ) ? null : (
                          <option value={editForm.instructor_id}>
                            {instructorName(Number(editForm.instructor_id))}
                          </option>
                        )}
                        {instructors.map((instructor) => (
                          <option key={instructor.id} value={instructor.id}>
                            {instructor.name} ({instructor.email})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-600"
                        value={editForm.instructor_id}
                        readOnly
                      />
                    )}
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : null}
            </article>
          ))}
        </div>

        {!loading && courses.length === 0 ? (
          <p className="mt-3 rounded-xl border border-slate-200 bg-white p-5 text-sm text-muted">
            No courses available.
          </p>
        ) : null}
      </section>

      {enrollTarget && isStudent ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="enrollment-title"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
              Course enrollment
            </p>
            <h2
              id="enrollment-title"
              className="mt-1 text-2xl font-bold text-ink"
            >
              {enrollTarget.code} - {enrollTarget.title}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {enrollTarget.semester} &middot; {enrollTarget.credit_hours}{' '}
              credit hours
            </p>

            <div className="mt-5 space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted">Tuition</span>
                <span className="font-semibold text-ink">
                  {courseFee(enrollTarget.credit_hours).toLocaleString()}{' '}
                  {COURSE_FEE_CURRENCY}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Payment method</span>
                <span className="font-semibold text-ink">
                  {paymentProvider.label}
                </span>
              </div>
            </div>

            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              This is a sandbox payment. No real money is charged. The payment
              provider interface is ready for a real gateway integration later.
            </p>

            <div className="mt-6 flex gap-2">
              <button
                type="button"
                onClick={() => void confirmEnrollment()}
                disabled={enrolling}
                className="flex-1 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
              >
                {enrolling
                  ? 'Processing...'
                  : `Pay ${courseFee(enrollTarget.credit_hours).toLocaleString()} ${COURSE_FEE_CURRENCY} & enroll`}
              </button>
              <button
                type="button"
                onClick={() => setEnrollTarget(null)}
                disabled={enrolling}
                className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
