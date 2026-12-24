# Micro-Frontend University Student Portal

A university student portal built from independent components. A React shell loads three micro-frontends (courses, grades, payments) at run time, and each one talks to small Laravel REST services that own their own data.

Group project for SWEG5107 Software Component Design, Department of Software Engineering, Addis Ababa Science and Technology University (AASTU).

> Academic project: only synthetic data is used and payments run in sandbox mode, so no real money is moved.

## Features

- Shell with login, role-based menu and protected routes, which loads the micro-frontends at run time (Module Federation)
- Courses: instructors manage courses, students enroll
- Grades: instructors enter scores in a gradebook (Mid Exam /20, Quiz /10, Project /20, Final Exam /50), students see their results and total /100
- Payments: students pay fees through a gateway adapter (sandbox and Chapa test mode)
- Notifications triggered by events (enrollment, grade saved, payment completed), shown in the shell header with an unread badge and inbox controls
- Reports: grade reports with filters and PDF/Excel export
- Authentication with Laravel Sanctum tokens and three roles

| Role | Can do |
| --- | --- |
| Student | View courses and enroll, check grades, pay fees, receive notifications |
| Instructor | Manage courses, enter grades, view and export reports |
| Admin | Manage users, roles and system settings |

## Architecture


Browser
  └── shell (3000)
        ├── courses-mfe  (5001)
        ├── grades-mfe   (5002)
        └── payments-mfe (5003)

Laravel REST services (each with its own database)
  ├── auth-service          (8004)
  ├── courses               (8001)
  ├── grades                (8002)
  ├── payments              (8003)
  ├── notification-service  (8005)
  └── report-service        (8006)


- Composition: hierarchical. The shell contains the micro-frontends and passes them the login token as a prop.
- Integration: loose coupling through REST. Micro-frontends never call each other, and every service owns its data.
- Security: each service verifies the bearer token with `auth-service` (`GET /api/me`) and checks the user's role on every request.

The entrance to the system is the shell: <http://localhost:3000>.

## Tech stack

| Layer | Technology |
| ---       | ---                                                                    |
| Front end | React, TypeScript, Vite, Tailwind CSS, React Router, Module Federation |
| Back end | Laravel (PHP 8.4), Laravel Sanctum |
| Database | MySQL 8 (one database and one user per service) |
| Packaging | Docker, Docker Compose, nginx |
| Tooling | GitHub, GitHub Actions, Jira |

## Project structure


.
├── shell/                  React host
├── courses-mfe/            React remote
├── grades-mfe/             React remote
├── payments-mfe/           React remote
├── auth-service/           Laravel API
├── courses/                Laravel API
├── grades/                 Laravel API
├── payments/               Laravel API
├── notification-service/   Laravel API
├── report-service/         Laravel API
├── contracts/              Shared contract files used by contract tests
├── e2e/                    End-to-end tests against the running Docker stack
├── docker/mysql/init.sql   Creates the databases and users
├── docker-compose.yml
└── .github/workflows/ci.yml


## Getting started with Docker (recommended)

Requirements: [Docker Desktop](https://www.docker.com/products/docker-desktop/) running, and free ports 3000, 5001 to 5003 and 8001 to 8006.


git clone <repository-url>
cd Micro-Frontend-University-Student-Portal
docker compose up -d --build


Load the sample data once the containers are running:


docker compose exec auth-service php artisan db:seed
docker compose exec courses php artisan db:seed
docker compose exec grades php artisan db:seed


Open <http://localhost:3000> and log in. The demo accounts are created by the seeders in `auth-service/database/seeders`.

Stop the system with `docker compose down`. Add `-v` to also delete the database volumes. The MySQL container does not publish a host port, so it does not clash with a local MySQL.

If you change a `VITE_` variable, rebuild the front-end images: `docker compose build shell courses-mfe grades-mfe payments-mfe`.

## Running without Docker (development)

Laravel services, in each service folder:

```bash
composer install
cp .env.example .env        # set the database and the other services' URLs
php artisan key:generate
php artisan migrate --seed
php artisan serve --port=8004   # auth-service 8004, courses 8001, grades 8002,
                                # payments 8003, notification-service 8005, report-service 8006
```

React apps, in each front-end folder:

bash
npm install
cp .env.example .env        # service URLs (VITE_ variables)
npm run dev                 # shell 3000, courses-mfe 5001, grades-mfe 5002, payments-mfe 5003


Start the micro-frontends before the shell, and add the shell and micro-frontend origins to the CORS settings of the Laravel services.

## Ports

| App | Port |
| --- | --- |
| shell | 3000 |
| courses-mfe / grades-mfe / payments-mfe | 5001 / 5002 / 5003 |
| courses / grades / payments | 8001 / 8002 / 8003 |
| auth-service | 8004 |
| notification-service | 8005 |
| report-service | 8006 |

## API overview

| Service | Main endpoints |
| --- | --- |
| auth-service | `POST /api/register`, `POST /api/login`, `GET /api/me`, `POST /api/logout`, `GET /api/users/lookup`, admin user routes |
| courses | `GET/POST/PUT/DELETE /api/courses`, `GET /api/courses/{id}/students`, `POST /api/courses/{id}/enroll`, `GET /api/my-courses` |
| grades | `GET /api/grades`, `GET/PUT /api/courses/{id}/grades` |
| payments | `GET /api/payments`, `GET /api/payments/summary`, `POST /api/payments` |
| notification-service | `POST /api/notify`, `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/{id}/read`, `POST /api/notifications/read-all` |
| report-service | grade reports with filters and PDF/Excel export |

Every protected request sends `Authorization: Bearer <token>` and `Accept: application/json`.

## Testing

```bash
cd grades          # or any Laravel service
php artisan test
```

- Each Laravel service has its own feature tests. Calls to other services are replaced with `Http::fake`.
- A contract test (`CoursesStudentsContractTest`) checks that the Courses and Grades services agree on the response of `GET /api/courses/{id}/students`, using `contracts/courses-students.json`.
- GitHub Actions runs the tests of every Laravel service and builds every React app on each push and pull request.

### End-to-end tests

The `e2e/` folder holds a dependency-free test suite that uses Node's built-in test runner and `fetch` against the Docker stack through the published host ports (auth 8004, courses 8001, grades 8002, payments 8003, notification-service 8005, report-service 8006).

Requirements: Docker Compose stack running and seeded, Node 22+.

```bash
docker compose up -d --build --wait
docker compose exec auth-service php artisan db:seed
docker compose exec courses php artisan db:seed
docker compose exec grades php artisan db:seed
cd e2e
npm test
```

- The tests read the admin credentials from `ADMIN_EMAIL` and `ADMIN_PASSWORD`, defaulting to the values in `auth-service/database/seeders` (`admin@gmail.com` / `12345678`).
- Every run registers users with unique e-mail addresses and creates courses with unique codes, so the suite can be repeated against the same stack.
- The suite waits for each service's `/up` endpoint before running, covering student auth/roles, enrollment notifications, gradebook and report PDF export, and sandbox payments with notifications.
- GitHub Actions runs the same suite in the `e2e` job (start stack, seed auth-service, courses and grades, `npm test`, print logs on failure, `docker compose down -v`).

## Team workflow

- One branch per feature (for example `feature/grades-entry`), never commits directly to `main`.
- Every change goes through a pull request reviewed by a teammate.
- Tasks, sprints and the burndown chart are tracked in Jira.

## Team

| Member        | Main components |
| ---           | ---                                                                      |
| Natnael Bacha | auth-service, courses (service and micro-frontend), shell, Docker and CI |
| Biniyam Cheru | Grades (service and micro-frontend) |
| Dagim Tadesse | Payments (service and micro-frontend) |
| Bitsuan Abate | Notification service and Report service |

## Reused components and credits

Laravel and Laravel Sanctum, React, Vite, `@module-federation/vite`, Tailwind CSS, MySQL, nginx and Docker official images.
