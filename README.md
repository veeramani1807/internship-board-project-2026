# InternHub Responsive Internship Board

A fictional student internship portal built with semantic HTML, CSS, and vanilla JavaScript. No frontend framework or external package is required.

## Features

- Search internship roles and filter by domain, location, and online/offline/hybrid work mode.
- View role-specific company, schedule, stipend, responsibilities, qualifications, and learning details.
- Apply to a selected role with validated personal and academic information.
- Choose a motivation suggestion or write a custom response.
- Optionally attach a PDF resume up to 5 MB.
- Review and correct field-level form errors; prevent duplicate applications for the same role and email in this browser.
- Save a confirmation record only after the browser database transaction completes.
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

Open `http://localhost:3000`. Express serves the existing frontend and its SQLite API. Internship listings, details, and student applications use the backend database. The admin signs in at `/admin-login.html`; there is no public admin registration.

Run backend checks from the repository root with `npm --prefix backend test`.

## Pages and files

- `index.html` — search and internship listings.
- `details.html?id=INT-101` — role-specific internship details.
- `application.html?id=INT-101` — selected internship application form.
- `success.html?reference=...` — verifies and displays the saved application.
- `internships.json` — fictional company and opportunity records.
- `board-data.js` — shared internship loading, formatting, and navigation helpers.
- `application-storage.js` — IndexedDB demo storage.
- `script.js`, `details.js`, `application.js`, `success.js` — page behavior.
- `style.css` — shared sage, concrete grey, burnt amber, warm off-white, and charcoal theme.

## Demo application storage limitations

Applications and optional resume PDFs are stored in IndexedDB in the current browser profile. They are not sent to companies, a server, or any other user. The success page verifies the record exists before displaying confirmation. Clearing this site's browser data removes demo records. This is not a secure production applicant database; do not enter sensitive real-world information. A real deployment needs an authenticated backend, secure file storage, privacy controls, and a retention policy.

The sample organizations, websites, roles, dates, and stipend values are fictional. `.example` company website domains are reserved examples and are shown as text rather than linked destinations.
