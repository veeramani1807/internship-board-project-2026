# InternHub Responsive Internship Board

A full-stack student internship portal built with semantic HTML, CSS, vanilla JavaScript, Express 5, and SQLite (`better-sqlite3`), hardened for Task 04 (Secure Application Integration).

## Features

- Search internship roles and filter by domain, location, and work mode (`Online`, `Offline`, `Hybrid`, `Remote`).
- View role-specific company, schedule, stipend, responsibilities, qualifications, and learning details.
- Visible loading indicators, API failure messages, and retry controls across listings, details, application, and admin pages.
- Client-side and server-side validated student application form with field-level feedback, duplicate (`409`) handling, and closed-internship protection.
- Admin dashboard (`admin.html`) protected by `HttpOnly; SameSite=Strict` opaque session cookies, `scrypt` password verification, and origin checks.
- Responsive layouts, keyboard-friendly controls, labelled fields, breadcrumbs, and mobile navigation.

## Run the full stack locally

Configure administrator credentials before starting the backend. Public administrator signup is disabled. From the repository root:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
npm run create-password-hash
```

The hash generator reads the password without echoing it and prints an `ADMIN_PASSWORD_HASH=scrypt$...` line. Put that line and a chosen `ADMIN_USERNAME` in `backend/.env`. Do not put the password or hash in source files or commit `.env`. `.env.example` contains placeholders only. Then start Express:

```powershell
npm start
```

Open `http://localhost:3000`. Express serves the existing frontend and its `/api` endpoints backed by `backend/database/internship_management.db` (`schema.sql` and repeatable `seed.sql`). The admin signs in at `/admin-login.html`; public self-registration is disabled (`403` on `/api/admin/setup`, redirect on `/admin-signup.html`).

## Pages and files

- `index.html` / `script.js` — search, filter, loading/error/retry states, and internship listings.
- `details.html` / `details.js` — role-specific internship details with error/retry handling and closed-role protection.
- `application.html` / `application.js` — client-validated student application form mapped to `POST /api/applications`.
- `success.html` / `success.js` — verifies and displays the submitted application confirmation receipt.
- `admin-login.html` / `admin.html` / `admin.js` — authenticated admin listing management.
- `board-data.js` — shared API client (`apiRequest`), formatting, and navigation helpers.
- `style.css` — shared sage, concrete grey, burnt amber, warm off-white, and charcoal theme.

## API Documentation

All JSON responses follow `{ "success": true, "data": ... }` or `{ "success": false, "error": { "message": ..., "details": [...] } }`. List endpoints include `pagination` (`page`, `limit`, `total`, `totalPages`).

| Method | Path | Auth | Behavior |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | API and SQLite health check |
| `GET` | `/api/internships` | Public | List, search, filter, and paginate internships (`?page=&limit=&search=&domain=&mode=&location=&applications_open=`) |
| `GET` | `/api/internships/:id` | Public | Fetch single internship details (`404` if missing) |
| `POST` | `/api/internships` | Admin | Create internship (`201`) |
| `PUT` | `/api/internships/:id` | Admin | Update internship (`200`) |
| `DELETE` | `/api/internships/:id` | Admin | Delete internship (`200`, cascades applications) |
| `POST` | `/api/applications` | Public | Submit validated student application (`201`, `400` invalid, `409` duplicate/closed, `429` rate limited) |
| `GET` | `/api/applications` | Admin | List/search/filter submitted applications |
| `GET` | `/api/applications/:id` | Admin | Get single application (`404` if missing) |
| `PUT` | `/api/applications/:id` | Admin | Update application |
| `DELETE` | `/api/applications/:id` | Admin | Delete application |
| `POST` | `/api/admin/login` | Public | Verify credentials and issue `HttpOnly; SameSite=Strict` session cookie (`429` when rate limited) |
| `GET` | `/api/admin/session` | Admin | Validate current admin session |
| `POST` | `/api/admin/logout` | Same-origin | Revoke session and clear cookie |
| `POST` | `/api/admin/setup` | Admin | Disabled (`403`) |

## Security features (Task 04)

- **Secure HTTP headers (`helmet`)**: Disables `X-Powered-By`, sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and applies a `Content-Security-Policy` restricting scripts, styles, forms, and frames to `'self'` / `'none'`.
- **Rate limiting (`express-rate-limit`)**: Protects `/api/*` (`200` req / 15 min), `POST /api/applications` (`15` req / 15 min), and `/api/admin/login` & `/api/admin/setup` (`15` req / 15 min), alongside per-IP failed login lockout in `admin-auth.js`. Configurable via `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_API_MAX`, `RATE_LIMIT_APPLICATION_MAX`, and `RATE_LIMIT_AUTH_MAX`.
- **Parameterized SQLite queries**: All queries in `backend/controllers/internships.js` and `backend/controllers/applications.js` use `better-sqlite3` prepared statements (`?` bindings), allowlisted column filters, and escaped `LIKE` wildcards (`ESCAPE '\'`).
- **Client & server input validation**: Both `application.js` and `backend/routes/api.js` enforce string types, lengths, email format, international phone format, `YYYY-MM` graduation dates, and motivation length (`20–2000` chars). Closed internships (`applications_open = 0`) and duplicate `(internship_id, applicant_email)` applications return `409`.
- **Safe error handling & static isolation**: Central error middleware returns structured JSON without stack traces, handles `413` payload limits and `400`/`409` SQLite constraint errors, and blocks access to `backend/` (including URL-encoded paths).

## Security checklist

- [x] `helmet` enabled with CSP, `X-Frame-Options: DENY`, `nosniff`, and `X-Powered-By` disabled
- [x] `express-rate-limit` active on `/api/*`, `POST /api/applications`, `POST /api/admin/login`, and `POST /api/admin/setup`
- [x] Parameterized `better-sqlite3` queries across all controllers with escaped `LIKE` patterns
- [x] Client-side and server-side (`express-validator`) validation on application and internship payloads
- [x] Duplicate `(internship_id, applicant_email)` and closed-internship submissions rejected with `409`
- [x] Admin routes protected by `HttpOnly; SameSite=Strict` opaque session cookies, `scrypt` password hashes, and origin checks (public signup disabled)
- [x] Secrets (`.env`, `*.pem`, `*.key`, `admin-cookies.txt`) and SQLite database files excluded via `.gitignore` and blocked from static serving
- [x] Automated tests cover submissions, validation failures, duplicates, SQLi payloads, security headers, and `429` rate limits

## Test results

Run the backend suite from the repository root:

```powershell
npm --prefix backend test
```

Latest verification (`node tests/api.test.js`): **10/10 tests passed** (`0` failures), covering schema/seed repeatability, blocked admin self-registration, admin auth guards & session lifecycle, internship/application CRUD, valid submissions, invalid field/type validation, duplicate `409` handling, closed-internship `409` rejection, Helmet headers, SQL injection resilience, and `429` rate limiting. Frontend and backend JavaScript syntax checks (`node --check`) also passed with zero errors.

## Sample data notice

The sample organizations, websites, roles, dates, and stipend values are fictional. `.example` company website domains are reserved examples and are shown as text rather than linked destinations. Do not commit `.env`, `node_modules/`, or local SQLite database files (`backend/database/*.db*`).
