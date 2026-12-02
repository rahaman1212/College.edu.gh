# API overview

All routes are under `/api`. JSON responses use `{ ok, data }` or `{ ok:false, error:{ message, fields? } }`. State-changing requests need the header `x-requested-with: nlc-web` (CSRF guard) and a same-origin `Origin`. Auth is the HttpOnly `nlc_session` cookie.

| Prefix | Access | Notes |
| --- | --- | --- |
| `/auth` | public / session | register, login (`identifier` = e-mail or student ID), logout, me, verify-email, forgot/reset/change-password |
| `/public` | public | settings, home, pages, programmes, news, events, announcements, gallery, testimonials, newsletter, contact, search, verify/:code |
| `/applications` | applicant / staff | apply, mine, documents, `/admin` list/export/detail/decision/enrol |
| `/student` | role `student` | dashboard, profile, courses, results, attendance, finance, learning, assignments, quizzes, discussions, elections, internships, document-requests |
| `/lecturer` | role `lecturer` | dashboard, courses, materials, assignments/grading, quizzes, attendance, results (draft → pending_approval), report |
| `/payments` | student; webhook by signature | config, initiate, verify/:ref, dev-simulate (disabled in production or when keys are set), webhook |
| `/account` | any signed-in user | notifications, messages, tickets, announcements, surveys, library, careers, avatar |
| `/documents` | signed-in (owner or staff) | id-card, transcript, statement, receipt, admission-letter, certificates |
| `/admin/*` | permission-guarded | settings, pages, upload, gallery, news, events, testimonials, announcements, subscribers, departments, programmes, courses, grades, fee-structures, scholarships, sessions, semesters, results approval, users, roles, students, staff, finance, library, careers, alumni, surveys, elections, staff-attendance, tickets, document-requests, audit, analytics, backups, dashboard |

Permissions are stored in the database (seeded from `server/lib/rbac.js`) and checked on every request by `requirePermission`; the Super Admin always holds all permissions. Role/permission changes are made in Admin → *Roles & permissions*.
