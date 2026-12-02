# NEW LIFE COLLEGE — Website, Admissions, Student Portal & LMS

*Empowering Minds. Transforming Futures.*

A full-stack college platform built with **React JS** (Vite + JSX), **Node.js / Express** and **embedded SQLite** (no database server, XAMPP or PHP required).

| Area | What is included |
| --- | --- |
| Public website | Home, About (with sub-pages), Admissions, Programmes, News, Events, Gallery, Downloads, Contact, Student Support, Calendar, Examinations, Verify-a-document, legal pages. Floating glass pill navbar, mobile drawer, dark/light mode, WhatsApp/support button, global search. |
| Admissions | Registration, e-mail verification, 5-step application with uploads, tracking, admin review/decisions, enrolment into a student record with a generated student ID, admission letter with QR verification. |
| Student portal | Dashboard, profile, course registration, learning (materials, assignments, quizzes, discussions), results/GPA, attendance, finance & payments, documents (ID card, transcript, statement, receipts), graduation check, calendar/exams, internships, elections, surveys, support. |
| Lecturer portal | Courses, materials, assignments + grading, quizzes, attendance, marks entry → approval workflow, announcements, class report. |
| Admin | Dashboard & analytics, applications, students (CRUD, CSV import/export), users & roles matrix, academics, results approval, finance, CMS (settings, logo/favicon/hero upload, pages, news, events, gallery, testimonials, announcements), tickets, document requests, library, careers, alumni, surveys, elections, staff attendance, audit logs, backups. |
| Security | Server-side RBAC, argon2id, HttpOnly session cookie, CSRF guard, rate limiting, Helmet CSP, validated uploads, parameterised SQL, audit trail. |

## Quick start (development)

```bash
npm install
cp .env.example .env        # edit JWT_SECRET and other local settings
npm run db:setup            # creates database/data/new_life_college.sqlite, migrates, seeds roles + Super Admin + demo data
npm run dev                 # API on :4000, web on http://localhost:5173
```

Sign in with the seeded Super Admin (`admin@example.com` / `ChangeMe!2026` — **change it immediately**) or a demonstration account
(`student@`, `lecturer@`, `registrar@`, `finance@`, `admissions@`, `administrator@`, `applicant@demo.nlc.test`, password `Demo!Pass2026`).
Use `node database/seed.js --base-only` to seed only roles, permissions, grades and the Super Admin (no demonstration data).

Full guides are in [`documentation/`](documentation):
[Local installation](documentation/INSTALLATION.md) · [Production deployment](documentation/DEPLOYMENT.md) · [Backup & recovery](documentation/BACKUP_RECOVERY.md) · [API overview](documentation/API.md) · [Security & honest status](documentation/SECURITY_AND_STATUS.md)

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | API + Vite dev server with hot reload |
| `npm run build` / `npm start` | Build the React app; Express serves `dist/` and the API on one port |
| `npm run db:migrate` / `db:seed` / `db:setup` | SQL migrations (`database/migrations`) and seeders |
| `npm test` | Integration tests against a separate SQLite test database (set up automatically) |

### Tests

```bash
npm test
```
The `pretest` step migrates and seeds `database/data/new_life_college_test.sqlite`. Covers CSRF, login enumeration, cookie flags, RBAC (student→admin, lecturer→student, privileged-role assignment), webhook signature rejection, idempotent payment crediting, the results approval workflow and upload validation.

## Content honesty

No statistics, names, accreditation, contacts, fees or programme durations are invented. Anything unknown is an **empty field or a clearly labelled placeholder** that an administrator replaces under *Admin → Website settings / Page content*. Sample gallery images are generated placeholders and labelled as such; demonstration records are flagged (`is_demo`, `is_sample`, `is_placeholder`, `@demo.nlc.test`).

## Project layout

```
database/   SQLite migrations, migrate.js, seed.js, data/ database files
server/     Express API (routes, services, middleware, lib)
src/        React app (components, layouts, features, pages, styles)
tests/      vitest + supertest integration tests
uploads/    public/ (served) and private/ (only via authorised routes) — not committed
backups/    SQLite snapshots — not committed
```
