# Goal Observation Tracker

Goal Observation Tracker is a private, multi-classroom data-collection application
for recording student goal observations and tracking teaching strategies.
Staff join through email-bound invitation links and authenticate with the
matching Google account. See
[`docs/GOAL_OBSERVATION_TRACKER_PRODUCT_REQUIREMENTS.md`](docs/GOAL_OBSERVATION_TRACKER_PRODUCT_REQUIREMENTS.md)
for the product requirements and implementation plan.

## Hosted classroom

The Vercel deployment opens at the sign-in screen. Invited staff use Google to
access their persistent Supabase-backed classrooms.

## Local development

This project requires Node.js 22 or later.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in a browser.

## Local database

The development database is PostgreSQL 17. With Docker installed, copy the
example environment file and start the database:

```bash
cp .env.example .env
docker compose up -d
```

Database schemas live in `src/db/schema/`. Generate and apply migrations with:

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

The seed command inserts a separate, clearly labeled synthetic classroom for
development tests. The production classroom is created by the
`public-classroom` migration and starts empty.

### Supabase and hosted environments

Supabase can provide the managed PostgreSQL database without changing the
Drizzle schema. Configure two server-only connection strings:

- `DATABASE_URL`: the Supabase transaction-pooler URI (port `6543`) used by the
  deployed application.
- `DATABASE_MIGRATION_URL`: the direct or session-pooler URI used only by
  Drizzle migrations and the synthetic seed command.

Add `sslmode=require&uselibpqcompat=true` to hosted connection strings if those
parameters are not already present. The compatibility flag gives Node's `pg`
driver the standard libpq meaning of `require`: encrypt the connection without
requiring a locally installed CA certificate. Use `sslmode=verify-full` instead
when the Supabase CA is installed and configured. The application automatically
limits Vercel runtime instances to one database connection. Never expose either
connection string with a `NEXT_PUBLIC_` prefix or commit credentials to Git.

The application connects to Supabase only through the server-side PostgreSQL
connection. Its public browser does not receive database credentials or direct
Data API table access.

### Google sign-in and classroom invitations

Before enabling authentication in a hosted environment:

1. Apply the database migration. Existing users become members of their current
   classroom, and unused entries from the old allowlist remain eligible as
   legacy Bears invitations.
2. In Google Cloud, create a Web OAuth client. Add the production and local
   site URLs as authorized JavaScript origins and add Supabase's callback URL
   from **Authentication → Providers → Google** as an authorized redirect URI.
3. In Supabase **Authentication → Providers**, enable Google and enter that
   client ID and secret. Disable email/password and anonymous sign-in.
4. In Supabase **Authentication → Hooks**, enable the **Before User Created**
   database hook using `pg-functions://postgres/public/before_user_created_allowlist`.
   The included local configuration enables the same hook.
5. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and
   `NEXT_PUBLIC_SITE_URL` in Vercel. The redirect URLs must include
   `<site-url>/auth/callback`.

Create future classrooms from a trusted development environment:

```bash
npm run classroom:create -- \
  --name "Owls" \
  --timezone "America/Los_Angeles" \
  --teacher-email "teacher@example.org"
```

The command requires `DATABASE_MIGRATION_URL` and `NEXT_PUBLIC_SITE_URL`, then
prints the first teacher's single-use, seven-day invitation link. Teachers can
invite additional Teachers or Assistants from the classroom Staff page; both
roles have the same classroom access, but only Teachers can manage invitations.
The app stores only invitation-token hashes.

## Quality checks

```bash
npm run lint
npm test
npm run typecheck
npm run build
```

## Reviewing and correcting observations

Open a student and choose **Progress**. The daily grid shows every recorded
score; expand a visit in **Visit history** to edit scores, no-data reasons,
strategy use, notes, or the visit date. Any active classroom staff member can
make corrections. Deleting one observation leaves its other visit observations
intact; deleting the last observation removes the empty visit. Deletions retain
the database records but exclude them from reports and duplicate warnings.

Use **Download parent report** for a completed landscape PDF for the selected
month or custom dates. Reports include the objectives, daily scores, and scoring
key. Multiple scores on one day remain separate within that day's cell. Internal
notes and staff details are excluded. The report uses the classroom timezone.

Before deploying these changes, run `npm run db:migrate` against the deployment's
database. The `observation_corrections` migration adds two nullable `deleted_at`
columns. Existing data remains visible. The PDF endpoint bundles the open-license
Noto Sans font from `src/assets/fonts/`; keep its license with the font.

### Goal deletion and backdated observations

Run `npm run db:migrate` before deploying the goal deletion changes. The new
migration adds `goals.deleted_at`. Deleted goals disappear from the student plan,
scoring, and goal/strategy editing; their existing observations and revisions
remain available in progress and reports.

New observation sessions include an observation date that defaults to today in
the classroom timezone. Staff can choose an earlier date. The selected date is
kept with the browser draft and shown during review. Past dates are stored at
local noon because no observation time is collected; today's observations retain
the actual submission time. The submission timestamp remains separate.
