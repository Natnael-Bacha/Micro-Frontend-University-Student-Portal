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

const panelClass =
  'rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_36px_-20px_rgba(15,23,42,0.18)]';
const inputClass =
  'w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100/70';
const labelClass = 'grid gap-1.5 text-xs font-semibold text-slate-600';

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
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5ZM4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z',
  layers: 'M12 3 3 7.5l9 4.5 9-4.5L12 3ZM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5',
  spark: 'M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M3 12h3M18 12h3M4.9 19.1 7 17M17 7l2.1-2.1M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  refresh: 'M20.5 12a8.5 8.5 0 1 1-2.5-6M20.5 3.5V9h-5.5',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 13l4 4L19 7',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z',
  user: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5',
  close: 'M6 6l12 12M18 6 6 18',
};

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
  const [createOpen, setCreateOpen] = useState(false);

  const canManage = role === 'instructor' || role === 'admin';
  const isStudent = role === 'student';
  const enrolledCourseIds = new Set(
    myCourses.map((enrollment) => enrollment.course_id),
  );
  const totalCredits = courses.reduce(
    (sum, course) => sum + course.credit_hours,
    0,
  );
  const myCredits = myCourses.reduce(
    (sum, enrollment) => sum + enrollment.course.credit_hours,
    0,
  );
  const instructorCount = new Set(courses.map((course) => course.instructor_id))
    .size;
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

  useEffect(() => {
    if (!createOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        setCreateOpen(false);
        setForm(emptyForm());
        setError('');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [createOpen, busy]);

  const openCreate = () => {
    setForm(emptyForm());
    setError('');
    setNotice('');
    setCreateOpen(true);
  };

  const closeCreate = () => {
    if (busy) {
      return;
    }

    setCreateOpen(false);
    setForm(emptyForm());
    setError('');
  };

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
      setCreateOpen(false);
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
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-ink">
            Courses
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Browse the catalogue and manage enrollment.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            {displayRole(role)}
          </span>
          {canManage ? (
            <button
              type="button"
              onClick={openCreate}
              disabled={loading || busy}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
            >
              <Icon d={ICONS.plus} className="h-4 w-4" />
              Create course
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || busy}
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
                <Icon d={ICONS.book} className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">Course catalogue</p>
                <p className="text-xs text-white/75">Available this term</p>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
              {displayRole(role)}
            </span>
          </div>
          <p className="relative mt-6 text-3xl font-bold tracking-tight">
            {loading ? '—' : courses.length}
          </p>
          <div className="relative mt-5 flex items-center justify-between border-t border-white/15 pt-3.5 text-xs font-medium text-white/85">
            <span>
              {loading ? 'Loading...' : `${totalCredits} credit hours offered`}
            </span>
            <Icon d={ICONS.arrow} className="h-4 w-4" />
          </div>
        </article>

        <article className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Icon d={ICONS.layers} className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">
                {isStudent ? 'My enrollments' : 'Credit hours'}
              </p>
              <p className="text-xs text-muted">
                {isStudent ? 'Registered courses' : 'Across the catalogue'}
              </p>
            </div>
          </div>
          <p className="mt-6 text-3xl font-bold tracking-tight text-ink">
            {loading ? '—' : isStudent ? myCourses.length : totalCredits}
          </p>
          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs font-medium text-muted">
            <span>{isStudent ? 'Active this semester' : 'Total credit load'}</span>
            <Icon d={ICONS.arrow} className="h-4 w-4 text-brand-600" />
          </div>
        </article>

        <article className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Icon
                d={isStudent ? ICONS.spark : ICONS.user}
                className="h-5 w-5"
              />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">
                {isStudent ? 'Enrolled credits' : 'Teaching staff'}
              </p>
              <p className="text-xs text-muted">
                {isStudent ? 'Current study load' : 'Instructors assigned'}
              </p>
            </div>
          </div>
          <p className="mt-6 text-3xl font-bold tracking-tight text-ink">
            {loading ? '—' : isStudent ? myCredits : instructorCount}
          </p>
          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs font-medium text-muted">
            <span>
              {isStudent
                ? `Est. tuition ${courseFee(myCredits).toLocaleString()} ${COURSE_FEE_CURRENCY}`
                : 'Across all courses'}
            </span>
            <Icon d={ICONS.arrow} className="h-4 w-4 text-brand-600" />
          </div>
        </article>
      </section>

      {isStudent ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-ink">
                My courses
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                Courses you are currently enrolled in.
              </p>
            </div>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm">
              {myCourses.length} enrolled
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {myCourses.map((enrollment) => (
              <article
                key={enrollment.id}
                className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-brand-200 hover:shadow-md"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <Icon d={ICONS.book} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                    {enrollment.course.code}
                  </p>
                  <h3 className="mt-0.5 truncate font-semibold text-ink">
                    {enrollment.course.title}
                  </h3>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Active &middot; {enrollment.course.semester}
                  </p>
                </div>
              </article>
            ))}
          </div>
          {myCourses.length === 0 && !loading ? (
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/70 px-5 py-5 text-sm text-muted">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                <Icon d={ICONS.book} className="h-4 w-4" />
              </span>
              You are not enrolled in any courses yet.
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-ink">
              Available courses
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              Explore the full catalogue for this term.
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm">
            {courses.length} courses
          </span>
        </div>

        {loading ? (
          <div className={`${panelClass} p-6 text-sm text-muted`}>
            Loading courses...
          </div>
        ) : null}

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <article
              key={course.id}
              className={`${panelClass} flex flex-col p-6 transition hover:border-brand-200`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100 text-brand-700 ring-1 ring-brand-100">
                    <Icon d={ICONS.book} className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                      {course.code}
                    </p>
                    <h3 className="mt-0.5 text-base font-semibold leading-snug text-ink">
                      {course.title}
                    </h3>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {course.credit_hours} cr
                </span>
              </div>

              <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">
                {course.description}
              </p>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-400" />
                {course.semester} &middot; {instructorName(course.instructor_id)}
              </p>

              {isStudent || canManage ? (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  {isStudent ? (
                    enrolledCourseIds.has(course.id) ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        <Icon d={ICONS.check} className="h-4 w-4" />
                        Enrolled
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openEnrollment(course)}
                        disabled={busy}
                        className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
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
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-200"
                      >
                        <Icon d={ICONS.edit} className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeCourse(course)}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-200 disabled:opacity-60"
                      >
                        <Icon d={ICONS.trash} className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </>
                  ) : null}
                </div>
              ) : null}

              {editing?.id === course.id ? (
                <form
                  className="mt-4 grid gap-3 border-t border-slate-100 pt-4"
                  onSubmit={saveEdit}
                >
                  <label className={labelClass}>
                    Code
                    <input
                      className={inputClass}
                      value={editForm.code}
                      onChange={(event) =>
                        setEditForm({ ...editForm, code: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label className={labelClass}>
                    Title
                    <input
                      className={inputClass}
                      value={editForm.title}
                      onChange={(event) =>
                        setEditForm({ ...editForm, title: event.target.value })
                      }
                      required
                    />
                  </label>
                  <label className={labelClass}>
                    Description
                    <textarea
                      className={`${inputClass} min-h-20 resize-y`}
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
                    <label className={labelClass}>
                      Credit hours
                      <input
                        className={inputClass}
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
                    <label className={labelClass}>
                      Semester
                      <input
                        className={inputClass}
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
                  <label className={labelClass}>
                    Instructor
                    {role === 'admin' ? (
                      <select
                        className={inputClass}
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
                        className={`${inputClass} border-slate-200 bg-slate-100 text-slate-600`}
                        value={editForm.instructor_id}
                        readOnly
                      />
                    )}
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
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
          <div className={`${panelClass} p-6 text-sm text-muted`}>
            No courses available.
          </div>
        ) : null}
      </section>

      {createOpen && canManage ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeCreate();
            }
          }}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-course-title"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-5">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <Icon d={ICONS.plus} className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                    Course catalogue
                  </p>
                  <h2
                    id="create-course-title"
                    className="mt-1 text-xl font-bold tracking-tight text-ink"
                  >
                    Create course
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Add a new course to the catalogue.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCreate}
                disabled={busy}
                aria-label="Close create course form"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-ink disabled:opacity-60"
              >
                <Icon d={ICONS.close} className="h-4 w-4" />
              </button>
            </div>

            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={createCourse}
            >
              <div className="grid gap-4 overflow-y-auto px-6 py-5 md:grid-cols-2">
                {error ? (
                  <p
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 md:col-span-2"
                  >
                    <Icon
                      d={ICONS.alert}
                      className="mt-0.5 h-4 w-4 shrink-0"
                    />
                    {error}
                  </p>
                ) : null}
                <label className={labelClass}>
                  Code
                  <input
                    className={inputClass}
                    value={form.code}
                    onChange={(event) =>
                      setForm({ ...form, code: event.target.value })
                    }
                    autoFocus
                    required
                  />
                </label>
                <label className={labelClass}>
                  Title
                  <input
                    className={inputClass}
                    value={form.title}
                    onChange={(event) =>
                      setForm({ ...form, title: event.target.value })
                    }
                    required
                  />
                </label>
                <label className={`${labelClass} md:col-span-2`}>
                  Description
                  <textarea
                    className={`${inputClass} min-h-24 resize-y`}
                    value={form.description}
                    onChange={(event) =>
                      setForm({ ...form, description: event.target.value })
                    }
                    required
                  />
                </label>
                <label className={labelClass}>
                  Credit hours
                  <input
                    className={inputClass}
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
                <label className={labelClass}>
                  Semester
                  <input
                    className={inputClass}
                    value={form.semester}
                    onChange={(event) =>
                      setForm({ ...form, semester: event.target.value })
                    }
                    required
                  />
                </label>
                {role === 'admin' ? (
                  <label className={`${labelClass} md:col-span-2`}>
                    Instructor
                    <select
                      className={inputClass}
                      value={form.instructor_id}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          instructor_id: event.target.value,
                        })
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
                        No registered instructors yet. Register one from the
                        admin Users page first.
                      </span>
                    ) : null}
                  </label>
                ) : null}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
                <button
                  type="button"
                  onClick={closeCreate}
                  disabled={busy}
                  className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    busy || (role === 'admin' && instructors.length === 0)
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
                >
                  <Icon d={ICONS.plus} className="h-4 w-4" />
                  {busy ? 'Saving...' : 'Create course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {enrollTarget && isStudent ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div
            className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="enrollment-title"
          >
            <div className="p-6">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <Icon d={ICONS.book} className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                    Course enrollment
                  </p>
                  <h2
                    id="enrollment-title"
                    className="mt-1 text-xl font-bold tracking-tight text-ink"
                  >
                    {enrollTarget.code} - {enrollTarget.title}
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {enrollTarget.semester} &middot; {enrollTarget.credit_hours}{' '}
                    credit hours
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-2.5 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-slate-100">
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

              <p className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                <Icon d={ICONS.alert} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                This is a sandbox payment. No real money is charged. The payment
                provider interface is ready for a real gateway integration later.
              </p>
            </div>

            <div className="flex gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
              <button
                type="button"
                onClick={() => void confirmEnrollment()}
                disabled={enrolling}
                className="flex-1 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
              >
                {enrolling
                  ? 'Processing...'
                  : `Pay ${courseFee(enrollTarget.credit_hours).toLocaleString()} ${COURSE_FEE_CURRENCY} & enroll`}
              </button>
              <button
                type="button"
                onClick={() => setEnrollTarget(null)}
                disabled={enrolling}
                className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-60"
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
