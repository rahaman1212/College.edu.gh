# Local installation (Windows, macOS, Linux)

No XAMPP, Apache, PHP, MySQL or phpMyAdmin is needed. The database is a single embedded SQLite file managed by Node's built-in `node:sqlite` module.

1. **Install** [Node.js LTS](https://nodejs.org) (v22.5+ required for `node:sqlite`; v22.22+ recommended).
2. In the project folder:
   ```bash
   npm install
   cp .env.example .env      # Windows: copy .env.example .env
   ```
3. Edit `.env`:
   - `DB_FILE=database/data/new_life_college.sqlite` (or another path; the folder is created automatically).
   - `JWT_SECRET=` a long random string, e.g. run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
   - SMTP is optional locally; verification and reset links are printed in the API console and also shown on-screen in development.
4. Create the database, tables and seed data:
   ```bash
   npm run db:setup
   ```
   This writes `database/data/new_life_college.sqlite`. Use any SQLite viewer (for example DB Browser for SQLite) if you want to inspect it.
5. Run:
   ```bash
   npm run dev
   ```
   Website: <http://localhost:5173> · API health: <http://localhost:4000/api/health>
6. Sign in as the Super Admin and **change the password** (Account settings). Then go to *Website settings* to upload the logo, favicon and hero image and enter the real contact details.

### Troubleshooting
- `ERR_UNKNOWN_BUILTIN_MODULE` / SQLite warning — upgrade Node.js to v22.5+ (v22.22+ recommended). The `ExperimentalWarning` is expected.
- Database locked — close any SQLite viewer holding an exclusive lock; WAL mode is enabled.
- Password/account issue — delete `database/data/new_life_college.sqlite` and run `npm run db:setup` again (this erases data).
- Verification / reset e-mails appear in the API console until SMTP is configured.
