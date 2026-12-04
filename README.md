# Meridian Enterprise Learning & Workforce Portal

An integrated B2B SaaS platform unifying **AI Corporate Learning Management**, **Workforce Analytics & Competency Intelligence**, and **AI Customer Services & Learning Support** on a shared PostgreSQL relational model.

## Project Structure

- `server.ts` — Full-stack Express API server with Firebase Admin token verification, RBAC guards, Vite dev middleware, and server-side Gemini AI endpoints.
- `src/db/schema.ts` — Normalized 25-table PostgreSQL schema (Drizzle ORM) with tenant isolation (`organization_id`), foreign keys, and indexes.
- `src/db/index.ts` — PostgreSQL `pg` connection pool (`Object Method`) and Drizzle ORM client.
- `src/db/seed.ts` — Deterministic synthetic demo dataset generator (1 organization, 5 departments, 1,250 employees, 10 job positions, 15 training programs, 8 competency categories, assessments, training records, knowledge base, and tickets) plus reset routine.
- `src/services/analytics.ts` — Deterministic TypeScript/SQL analytics calculations (KPIs, skills gaps `Target - Actual`, pre/post-test learning improvement `Post - Pre` with `"Insufficient Data"` honesty).
- `src/services/gemini.ts` — Server-side `@google/genai` SDK integrations (`gemini-4-hydrogen`) for grounded RAG learning Q&A, AI assessment drafting, analytics explanations, and support triage.
- `src/middleware/auth.ts` — Firebase ID token verification, Demo Mode role session handler, RBAC enforcement, and audit logger.
- `src/components/` — Modular React + TypeScript UI views across Overview, LMS, Analytics, Support, Employees, Reports, and Settings.

## Environment Variables

Configure the following environment variables (do not commit secrets):

- `GEMINI_API_KEY` — Google Gemini API key (server-side only).
- `SQL_HOST` — PostgreSQL / Cloud SQL Auth Proxy socket or host.
- `SQL_DB_NAME` — PostgreSQL database name.
- `SQL_USER` — Application read/write database user.
- `SQL_PASSWORD` — Application database user password.
- `SQL_ADMIN_USER` — Migration admin user (for `drizzle-kit`).
- `SQL_ADMIN_PASSWORD` — Migration admin password.
- `APP_URL` — Hosted application URL.

## Running Locally

```bash
npm install
npx drizzle-kit push --config=src/db/drizzle.config.ts
npm run dev
```

The portal starts on `http://localhost:3000`.

## Building & Deploying to Cloud Run / Firebase App Hosting

```bash
npm run build
npm run start
```

Attach the Cloud SQL PostgreSQL instance and inject `GEMINI_API_KEY` and `SQL_*` secrets in your Cloud Run service configuration. Ensure `firebase-applet-config.json` matches your Firebase project for Google Sign-In.
