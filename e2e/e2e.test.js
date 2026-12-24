import assert from 'node:assert/strict';
import { before, test } from 'node:test';

const AUTH_URL = 'http://localhost:8004';
const COURSES_URL = 'http://localhost:8001';
const GRADES_URL = 'http://localhost:8002';
const PAYMENTS_URL = 'http://localhost:8003';
const NOTIFICATIONS_URL = 'http://localhost:8005';
const REPORT_URL = 'http://localhost:8006';

const SERVICES = {
  auth: AUTH_URL,
  courses: COURSES_URL,
  grades: GRADES_URL,
  payments: PAYMENTS_URL,
  notifications: NOTIFICATIONS_URL,
  reports: REPORT_URL,
};

const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@gmail.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? '12345678';

const RUN_ID = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
let sequence = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function uniqueEmail(prefix) {
  sequence += 1;
  return `${prefix}-${RUN_ID}-${sequence}@example.com`;
}

function uniqueCourseCode() {
  sequence += 1;
  return `E2E${Date.now().toString(36)}${sequence.toString(36)}`.toUpperCase();
}

async function waitForService(name, baseUrl, { attempts = 60, delayMs = 2000 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/up`, {
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        return;
      }
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts) {
      await sleep(delayMs);
    }
  }
  throw new Error(`${name} did not become ready at ${baseUrl}: ${lastError?.message ?? 'unknown error'}`);
}

async function api(baseUrl, path, { method = 'GET', token, body, raw = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (raw) {
    return response;
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: response.status, headers: response.headers, data };
}

function assertStatus(response, expected, label) {
  assert.equal(
    response.status,
    expected,
    `${label}: expected HTTP ${expected}, got ${response.status} (${JSON.stringify(response.data)})`,
  );
}

async function login(email, password) {
  const response = await api(AUTH_URL, '/api/login', {
    method: 'POST',
    body: { email, password },
  });
  assertStatus(response, 200, 'login');
  return response.data;
}

async function loginAdmin() {
  const data = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  assert.ok(data.token, 'admin login must return a token');
  return data;
}

async function createStudent() {
  const email = uniqueEmail('student');
  const password = 'password123';

  const register = await api(AUTH_URL, '/api/register', {
    method: 'POST',
    body: { name: 'E2E Student', email, password },
  });
  assertStatus(register, 201, 'register student');

  const session = await login(email, password);
  return { email, password, token: session.token, id: session.user.id };
}

async function createInstructor(adminToken) {
  const email = uniqueEmail('instructor');
  const password = 'password123';

  const register = await api(AUTH_URL, '/api/admin/register', {
    method: 'POST',
    token: adminToken,
    body: { name: 'E2E Instructor', email, password, role: 'instructor' },
  });
  assertStatus(register, 201, 'admin registers instructor');
  assert.equal(register.data.user.role, 'instructor');

  const session = await login(email, password);
  return { email, password, token: session.token, id: session.user.id };
}

async function createCourse(instructor, { semester = '2026-1' } = {}) {
  const code = uniqueCourseCode();
  const response = await api(COURSES_URL, '/api/courses', {
    method: 'POST',
    token: instructor.token,
    body: {
      code,
      title: 'E2E Test Course',
      description: 'Course created by the end-to-end test suite.',
      credit_hours: 3,
      semester,
      instructor_id: instructor.id,
    },
  });
  assertStatus(response, 201, 'instructor creates course');
  assert.equal(response.data.code, code);
  return response.data;
}

async function enrollStudent(student, course) {
  const response = await api(COURSES_URL, `/api/courses/${course.id}/enroll`, {
    method: 'POST',
    token: student.token,
    body: {
      payment_provider: 'sandbox',
      payment_reference: `E2E-${RUN_ID}-${course.id}`,
    },
  });
  assertStatus(response, 201, 'student enrolls in course');
  assert.equal(Number(response.data.course_id), Number(course.id));
  assert.equal(Number(response.data.student_id), Number(student.id));
  return response.data;
}

async function listNotifications(student) {
  const response = await api(NOTIFICATIONS_URL, '/api/notifications', {
    token: student.token,
  });
  assertStatus(response, 200, 'list student notifications');
  const notifications = response.data?.data ?? response.data;
  assert.ok(Array.isArray(notifications), 'notifications response must contain an array');
  return notifications;
}

async function waitForNotification(student, predicate, { attempts = 10, delayMs = 500 } = {}) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const notifications = await listNotifications(student);
    const match = notifications.find(predicate);
    if (match) {
      return match;
    }
    if (attempt < attempts) {
      await sleep(delayMs);
    }
  }
  const notifications = await listNotifications(student);
  throw new Error(
    `Expected notification was not created. Seen: ${JSON.stringify(notifications.map((n) => ({ type: n.type, reference: n.reference, course_id: n.course_id })))}`,
  );
}

before(async () => {
  await Promise.all(
    Object.entries(SERVICES).map(([name, url]) => waitForService(name, url)),
  );
});

test('student can register, log in, read /api/me, and cannot create a course', async () => {
  const email = uniqueEmail('student');
  const password = 'password123';

  const register = await api(AUTH_URL, '/api/register', {
    method: 'POST',
    body: { name: 'E2E Student', email, password },
  });
  assertStatus(register, 201, 'register student');
  assert.equal(register.data.user.role, 'student');

  const session = await login(email, password);
  assert.ok(session.token, 'login must return a token');

  const me = await api(AUTH_URL, '/api/me', { token: session.token });
  assertStatus(me, 200, 'get current user');
  assert.equal(me.data.user.role, 'student');
  assert.equal(me.data.user.email, email);

  const createCourse = await api(COURSES_URL, '/api/courses', {
    method: 'POST',
    token: session.token,
    body: {
      code: uniqueCourseCode(),
      title: 'Student Course Attempt',
      description: 'Students must not be able to create courses.',
      credit_hours: 3,
      semester: '2026-1',
      instructor_id: 1,
    },
  });
  assertStatus(createCourse, 403, 'student cannot create a course');
});

test('instructor creates a course, student enrolls, and course_enrolled notification is stored', async () => {
  const admin = await loginAdmin();
  const instructor = await createInstructor(admin.token);
  const course = await createCourse(instructor);
  const student = await createStudent();

  await enrollStudent(student, course);

  const notification = await waitForNotification(
    student,
    (n) => n.type === 'course_enrolled' && Number(n.course_id) === Number(course.id),
  );

  assert.equal(notification.course_code, course.code);
  assert.equal(Number(notification.recipient_id), Number(student.id));
  assert.equal(notification.channel, 'in_app');
  assert.ok(notification.title);
  assert.ok(notification.message);
});

test('instructor saves grades, student sees them in grades and report, and PDF export works', async () => {
  const admin = await loginAdmin();
  const instructor = await createInstructor(admin.token);
  const course = await createCourse(instructor);
  const student = await createStudent();

  await enrollStudent(student, course);

  const save = await api(GRADES_URL, `/api/courses/${course.id}/grades`, {
    method: 'PUT',
    token: instructor.token,
    body: {
      students: [
        {
          student_id: student.id,
          mid_exam: 18,
          quiz: 9,
          project: 17,
          final_exam: 45,
        },
      ],
    },
  });
  assertStatus(save, 200, 'instructor saves course grades');
  assert.equal(save.data.length, 4);

  const grades = await api(GRADES_URL, '/api/grades', { token: student.token });
  assertStatus(grades, 200, 'student lists grades');
  assert.ok(Array.isArray(grades.data), 'grades response must be an array');

  const courseGrades = grades.data.filter((grade) => Number(grade.course_id) === Number(course.id));
  assert.equal(courseGrades.length, 4);
  const midExam = courseGrades.find((grade) => grade.assessment === 'Mid Exam');
  assert.ok(midExam, 'Mid Exam grade must be present');
  assert.equal(Number(midExam.score), 18);
  assert.equal(Number(midExam.max_score), 20);
  assert.equal(midExam.letter_grade, 'A+');

  const report = await api(REPORT_URL, '/api/reports/grades', { token: student.token });
  assertStatus(report, 200, 'student fetches grade report');
  assert.ok(report.data.summary.total_records >= 4);

  const reportRecords = report.data.records.filter(
    (record) => Number(record.course_id) === Number(course.id),
  );
  assert.equal(reportRecords.length, 4);
  assert.ok(reportRecords.some((record) => Number(record.score) === 18));
  assert.ok(reportRecords.some((record) => record.course_code === course.code));

  const pdfResponse = await api(REPORT_URL, '/api/reports/grades/export?format=pdf', {
    token: student.token,
    raw: true,
  });
  assert.equal(pdfResponse.status, 200, 'PDF export must return HTTP 200');
  assert.match(pdfResponse.headers.get('content-type') ?? '', /application\/pdf/);
  const pdf = Buffer.from(await pdfResponse.arrayBuffer());
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.ok(pdf.length > 100, 'PDF export must not be empty');
});

test('student payment completes and payment_completed notification is stored', async () => {
  const student = await createStudent();

  const paymentResponse = await api(PAYMENTS_URL, '/api/payments', {
    method: 'POST',
    token: student.token,
    body: {
      description: 'E2E tuition payment',
      amount: 1500,
      currency: 'ETB',
    },
  });
  assertStatus(paymentResponse, 201, 'student creates payment');

  const payment = paymentResponse.data;
  assert.equal(payment.status, 'completed');
  assert.equal(payment.provider, 'sandbox');
  assert.equal(Number(payment.student_id), Number(student.id));
  assert.equal(Number(payment.amount), 1500);
  assert.equal(payment.currency, 'ETB');
  assert.ok(payment.reference, 'payment must have a reference');

  const notification = await waitForNotification(
    student,
    (n) => n.type === 'payment_completed' && n.reference === payment.reference,
  );

  assert.equal(Number(notification.recipient_id), Number(student.id));
  assert.equal(Number(notification.amount), 1500);
  assert.equal(notification.currency, 'ETB');
  assert.equal(notification.channel, 'in_app');
});
