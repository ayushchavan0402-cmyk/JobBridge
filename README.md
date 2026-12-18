# JobBridge

JobBridge is an open-source job portal built with **Node.js**, **Express**, **SQLite (`better-sqlite3`)**, and **EJS** that connects job seekers with employers.

## Tech Stack

- **Backend:** Node.js, Express (`routes`, `controllers`, `models`)
- **Templates & Frontend:** EJS, HTML, CSS, vanilla JavaScript
- **Database & Sessions:** SQLite (`better-sqlite3`) + persistent SQLite-backed `express-session` store
- **Security:** `helmet`, `express-rate-limit`, `bcrypt`, `express-validator`, `httpOnly`/`sameSite` cookies
- **Testing:** Jest and Supertest

## Local Setup

1. **Install dependencies** (requires Node.js 22+ / 24.x):

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` if you want to customize `PORT`, `SESSION_SECRET`, `DB_PATH`, or `UPLOAD_DIR`.

3. **Seed demo data (optional):**

   ```bash
   npm run seed
   ```

   Demo credentials created by the seed script:
   - Employer: `employer@jobbridge.dev` / `Password123!`
   - Job Seeker: `seeker@jobbridge.dev` / `Password123!`

4. **Start the server:**

   ```bash
   npm start
   ```

   The app listens on `http://0.0.0.0:3000` (or `process.env.PORT`) and automatically creates the SQLite schema and storage folders on first start.

5. **Run tests:**

   ```bash
   npm test
   ```

## Environment Variables

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `3000` | Port the HTTP server listens on (`0.0.0.0`) |
| `NODE_ENV` | No | `development` | Set to `production` in production environments |
| `SESSION_SECRET` | **Yes in production** | Dev fallback | Long random secret used to sign session cookies |
| `DB_PATH` | No | `./data/jobbridge.db` | Path to SQLite database file (parent directory is created automatically) |
| `UPLOAD_DIR` | No | `./uploads/resumes` | Directory for private resume PDFs outside `public/` (created automatically) |
| `SEED_ON_START` | No | `false` | Set to `true` to seed demo data on startup when the `users` table is empty |

## Deployment

JobBridge runs on **Render** or any standard Node.js host without extra OS build tools (`better-sqlite3` and `bcrypt` ship prebuilt Linux binaries).

### Deploying on Render

1. **Create a Web Service** connected to this repository:
   - **Runtime:** Node (Node `24.x` is pinned via `package.json` `"engines"`)
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`

2. **Attach a Persistent Disk** (so your SQLite database, sessions, and uploaded resumes survive deploys and restarts):
   - **Mount Path:** `/var/data`

3. **Set Environment Variables** in the Render dashboard:
   - `NODE_ENV=production`
   - `SESSION_SECRET=<generate a strong 32+ character random string>`
   - `DB_PATH=/var/data/jobbridge.db`
   - `UPLOAD_DIR=/var/data/uploads/resumes`
   - `SEED_ON_START=true` *(optional — seeds demo accounts and sample jobs only if the database has zero users)*

4. **Production Behavior:**
   - The server binds to `0.0.0.0:$PORT` and enables `trust proxy` (`1`) so HTTPS cookies and rate limiting work behind Render's reverse proxy.
   - Startup fails fast if `NODE_ENV=production` and `SESSION_SECRET` is missing or left as the `.env.example` placeholder.
   - Session cookies use `httpOnly`, `sameSite: 'lax'`, `secure: true`, and are persisted in SQLite (`DB_PATH`).
   - Helmet security headers and `express-rate-limit` stay enabled, and stack traces are never shown to users.

### Deploying on Any Other Node Host

On a VPS, Fly.io, Railway, or Docker container:
1. Mount persistent storage for SQLite and resume uploads, and point `DB_PATH` and `UPLOAD_DIR` to it.
2. Put a reverse proxy (Nginx, Caddy, or platform load balancer) with HTTPS in front of Node (`trust proxy` is enabled automatically when `NODE_ENV=production`).
3. Set `NODE_ENV=production` and a strong `SESSION_SECRET`, then start the app with `npm start`.
