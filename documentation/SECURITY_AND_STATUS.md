# Security measures and honest status

## Implemented and covered by automated tests
CSRF header + Origin check · HttpOnly SameSite cookie · generic login errors · account lockout · RBAC on every protected route · privileged roles assignable only by a Super Admin · webhook signature rejection · idempotent payment crediting · results hidden until approved and locked after publication · upload validation (MIME + extension + image decode) · private files not served statically.

## Implemented and exercised against the embedded SQLite database
Portal, public, applicant, student, lecturer and admin API flows are covered by integration and local smoke scripts; the React app builds successfully. Responsive layout, dark/light mode and the mobile drawer should still be checked in a browser at 375 px before launch.

## Implemented but NOT tested against live third parties
- **Paystack** initialise/verify/webhook code follows the documented API but has **not** been run against Paystack with real or test keys. Use Paystack test keys and run a test transaction before going live. Without keys the app offers bank transfer (manual verification by finance) and a development-only simulator that is disabled in production.
- **SMTP e-mail** (nodemailer) — without SMTP settings, e-mails are printed to the server console. Test with your provider.
- **SMS / WhatsApp API** — not implemented; the WhatsApp button is a plain `wa.me` link using the number you enter in settings.

## Needs the college's input before launch
Real logo, favicon, hero media, photographs, contact details, programme durations/requirements/fees, accreditation and affiliation statements, leadership profiles, statistics (the homepage labels them as placeholders until marked verified), and legal text reviewed by a qualified person (Data Protection Act, 2012 — Act 843).

## Known limitations
No two-factor authentication; no virus scanning of uploads (add ClamAV in production); backups use SQLite `VACUUM INTO` snapshots and must be copied off-site; elections store a hashed voter ID so one vote per position is enforced, but the system has not been independently audited for high-stakes voting.
