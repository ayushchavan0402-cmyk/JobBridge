# JobBridge

JobBridge is an open-source job portal built with **Node.js**, **Express**, **SQLite (`better-sqlite3`)**, and **EJS** that connects job seekers with employers.

## Features

- **Authentication & Roles:** Register, log in, and log out as either a **Job Seeker** or **Employer**, with server-side role and ownership enforcement.
- **Profiles & Resumes:** Seekers can manage contact details, skills, education, work history, and a PDF resume; employers can manage company profiles and public company pages.
- **Job Listings:** Employers can create, edit, delete, and mark job listings as filled.
- **Combined Search & Filtering:** Keyword search across job title, description, and company name; filters for location, job type, and date posted; sorting and pagination; automatic hiding of filled and expired jobs.
- **Applications & Dashboards:** Seekers apply once per open job with a PDF resume (uploaded or reused from profile) and optional cover letter, track status, or withdraw applications; employers view applicant counts, review resumes, and update statuses (`Applied`, `Shortlisted`, `Rejected`, `Hired`).
- **Security:** Parameterised SQLite queries, `express-validator` validation, escaped EJS output, session-backed CSRF tokens, Helmet security headers (with CSP allowing same-origin CSS/JS), rate limiting, `bcrypt` password hashing, `httpOnly`/`sameSite` cookies, and private PDF uploads validated by extension, MIME type, size limit (5 MB), and `%PDF-` magic bytes.

## Tech Stack

- **Frontend:** HTML, CSS, vanilla JavaScript, EJS templates
- **Backend:** Node.js (`24.x`), Express (`routes`, `controllers`, `models`, `middleware`)
- **Database & Sessions:** SQLite (`better-sqlite3`) + persistent SQLite-backed `express-session` store
- **Testing:** Jest and Supertest

## Folder Structure

```text
├── .github/workflows/ci.yml
├── public/
│   ├── css/styles.css
│   └── js/main.js
├── src/
│   ├── config/          # Environment validation, SQLite init, session store
│   ├── controllers/     # Auth, profiles, jobs, applications, dashboards
│   ├── db/              # schema.sql and seed.js
│   ├── middleware/      # Auth, CSRF, rate limiting, locals, PDF upload
│   ├── models/          # Parameterised SQLite queries
│   ├── routes/          # Express route definitions
│   ├── views/           # Semantic EJS templates
│   ├── app.js
│   └── server.js
├── tests/               # Jest + Supertest suites
├── .env.example
├── .gitignore
├── CONTRIBUTING.md
├── LICENSE
└── package.json
```

## Local Setup

1. **Install dependencies** (Node.js 24.x):

   ```bash
   npm install
   ```

2. **Create `.env` from `.env.example`:**

   ```bash
   cp .env.example .env
   ```

3. **Seed demo data (optional):**

   ```bash
   npm run seed
   ```

   Demo credentials created by the seed script:
   - **Employer:** `employer@jobbridge.dev` / `Password123!`
   - **Job Seeker:** `seeker@jobbridge.dev` / `Password123!`

4. **Start the server:**

   ```bash
   npm start
   ```

   Open http://localhost:3000 (the schema and upload directories are created automatically on first start).

5. **Run tests:**

   ```bash
   npm test
   ```

## Environment Variables

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `3000` | Port the HTTP server binds to on `0.0.0.0` |
| `NODE_ENV` | No | `development` | Set to `production` in deployed environments |
| `SESSION_SECRET` | **Yes in production** | Dev fallback | Long random secret used to sign session cookies |
| `DB_PATH` | No | `./data/jobbridge.db` | SQLite database file path (parent directory created automatically) |
| `SESSION_DB_PATH` | No | Same as `DB_PATH` | Optional separate SQLite file path for `express-session` storage |
| `UPLOAD_DIR` | No | `./uploads/resumes` | Private folder for uploaded PDF resumes outside `public/` |
| `SEED_ON_START` | No | `false` | Set to `true` to seed demo data on startup when `users` is empty |

## Deployment

JobBridge runs on **Render** or any Node.js host without extra OS build tools (`better-sqlite3` and `bcrypt` include prebuilt Linux binaries).

### Deploying on Render

1. **Create a Web Service** from this GitHub repository (`main` branch):
   - **Runtime:** Node (`24.x` pinned via `package.json` `"engines"`)
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`

2. **Set Environment Variables** in Render:
   - `NODE_ENV` = `production`
   - `SESSION_SECRET` = *(click **Generate** in Render, or provide a 32+ character random secret)*
   - `SEED_ON_START` = `true` *(optional — seeds demo accounts/jobs on first boot when the DB is empty)*

3. **Storage (Persistent Disk recommended for production):**
   - **With a Render Persistent Disk** mounted at `/var/data`:
     - `DB_PATH` = `/var/data/jobbridge.db`
     - `SESSION_DB_PATH` = `/var/data/sessions.db`
     - `UPLOAD_DIR` = `/var/data/uploads/resumes`
   - **Without a Persistent Disk (Free tier preview):**
     - Omit `DB_PATH`, `SESSION_DB_PATH`, and `UPLOAD_DIR` so the app uses `./data/` and `./uploads/resumes/` (note: free-tier filesystems reset across deploys/spin-downs).

4. **Production Behavior:**
   - Binds to `0.0.0.0:$PORT` and sets `app.set('trust proxy', 1)` so `Secure` cookies and rate limiting work behind Render's HTTPS proxy.
   - Fails on startup with a clear error if `NODE_ENV=production` and `SESSION_SECRET` is missing or left as the placeholder.
   - Uses SQLite-backed sessions (`httpOnly`, `sameSite: 'lax'`, `secure: true`), Helmet CSP allowing same-origin CSS/JS, rate limiting, CSRF protection, custom 404/500 pages, and hides stack traces in production.

## License

MIT — see [LICENSE](LICENSE).
