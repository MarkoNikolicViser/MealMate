## MealMate

MealMate is a private, shared meal-planning app for a household. Keep breakfast and lunch favourites in one place, get a random nudge when you are stuck, plan the week, and build a shopping list from planned recipes.

## What is included

- Responsive dashboard, meals collection, randomizer, Monday–Sunday planner, shopping list, and settings.
- Meal CRUD with ingredient lists, instructions, tags, time, category, difficulty, notes, and image URL.
- Random suggestions filtered by category, time, difficulty, recent meals, and scheduled meals.
- Weighted random picks favor never-prepared meals, older cooking history, earlier prep times, and suggestions not yet shown this session. The randomizer can log a meal as prepared; recipe details are snapshotted in cooking history.
- Weekly plan previews that fill empty slots without replacing existing meals. Replacing an assigned slot asks for confirmation.
- Shared shopping list generated from planned meal ingredients, with persistent checked items and custom items.
- Shared-password protection using a signed, HTTP-only, secure-in-production session cookie. No user registration, Supabase Auth, or browser-side database access.
- Persistent, per-client login throttling (10 attempts per 15 minutes); only a keyed client-address digest is stored.
- Supabase PostgreSQL tables scoped by `household_id`, with RLS enabled and no anonymous/authenticated table policies.

## Stack

Next.js App Router, TypeScript strict mode, MUI, Supabase PostgreSQL, TanStack Query, React Hook Form, Zod, and date-fns.

## Local setup

### 1. Create a Supabase project

Create a Supabase project at [Supabase](https://supabase.com/dashboard). In **Project → SQL Editor → New query**, open each migration file below and run its complete contents in filename order (one query per file). Then run the seed:

1. [202612250001_initial_schema.sql](supabase/migrations/202612250001_initial_schema.sql) creates the original MVP tables and the initial household.
2. [202612250002_normalized_schema.sql](supabase/migrations/202612250002_normalized_schema.sql) upgrades recipes to normalized ingredient/tag tables and creates the weekly planning, cooking-history, and shopping-list tables. Existing meal, planner, and shopping-list data is migrated before the legacy columns/table are removed.
3. [202612250003_meal_favorites.sql](supabase/migrations/202612250003_meal_favorites.sql) adds household-shared recipe favorites.
4. [202612250004_login_rate_limits.sql](supabase/migrations/202612250004_login_rate_limits.sql) adds the persistent login-throttle table and service-role-only RPCs.
5. Run [seed.sql](supabase/seed.sql) to idempotently ensure the single `Our home` household is marked as the default.

The equivalent CLI flow is `npx supabase login`, `npx supabase init` (skip if the repo already has `supabase/config.toml`), `npx supabase link --project-ref YOUR_PROJECT_REF`, then `npx supabase db push` from the repository root. Run `supabase/seed.sql` in the SQL Editor after the migrations if your CLI workflow does not run seeds automatically. Never apply only a later migration to a fresh database; all four migrations are ordered upgrades.

Copy the project URL and the **service role** key from Project Settings → API. The service role key bypasses RLS, so it is used only by server route handlers and must never be placed in a `NEXT_PUBLIC_` variable or committed.

### 2. Configure the environment

From the project root, run `cp .env.example .env.local` once. Edit `.env.local` with the values below (do not paste real values into source files or commit them):

- `APP_PASSWORD`: a unique household passphrase of at least 12 UTF-8 bytes, shared privately between both users.
- `SESSION_SECRET`: at least 32 random bytes. Generate a value with `openssl rand -base64 48`.
- `NEXT_PUBLIC_SUPABASE_URL`: the Supabase project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: the private server-only service-role key.

Only the Supabase URL is public configuration. Never prefix the service-role key, shared password, or session secret with `NEXT_PUBLIC_`. Do not commit `.env`, `.env.local`, or any environment file containing real credentials; the repository ignores `.env*` except the safe `.env.example` template. Rotate the shared password by changing `APP_PASSWORD`; signed sessions remain valid until their 14-day expiry, so rotate `SESSION_SECRET` too to revoke every session immediately.

### 3. Install and run

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The first visit presents the shared household password gate. Once unlocked, both people see the same household data.

Other useful commands:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

## Vercel deployment

1. Push the project to a Git provider and import it into [Vercel](https://vercel.com/new).
2. In **Project → Settings → Environment Variables**, set `APP_PASSWORD`, `SESSION_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` for **Production**.
3. Do not copy production secrets or the production service-role key into Preview. For Preview deployments, use a separate Supabase staging project/database with its own migrations, service-role key, household password, and session secret. Otherwise leave the app secrets unset for Preview and do not expose preview deployments as a usable household app.
4. Deploy. Vercel serves the App Router routes, supplies the client network headers used for login throttling, and the session cookie is marked `Secure` in production.
5. In a Vercel Preview, verify the app uses the staging project’s environment-variable scope and can never read Production’s service-role key. Keep Supabase RLS enabled and do not add public policies for these application tables. The app accesses Postgres only from server-side route handlers with the service-role key.

Vercel Functions are stateless, which is compatible with signed sessions: the cookie contains an expiry and HMAC signature, not server memory state. Use a strong, private `SESSION_SECRET`; changing it revokes existing sessions.

## Security and architecture notes

- `src/proxy.ts` protects page routes and redirects locked sessions to `/access`. Every data route independently checks the signed cookie; protecting the UI alone is not treated as authorization.
- `src/lib/session.ts` signs and verifies session cookies with HMAC-SHA256, requiring a 32-byte session secret. Cookies are HTTP-only, `SameSite=Lax`, `Secure` in production, path-scoped to `/`, and expire after 14 days. Password comparison is timing-safe. Password verification and the service-role client run only on the server.
- `src/lib/supabase.ts` is marked `server-only`; data access is kept in server routes. The browser calls only the app's protected JSON endpoints.
- RLS is enabled on every application table, including the login-throttle table. No anonymous/authenticated policies are installed; table privileges are revoked from `PUBLIC`, `anon`, and `authenticated`. The service role is used only in server code, and only its dedicated RPC can access login-throttle entries.
- Login throttling allows 10 attempts per client per 15-minute window. It hashes the trusted proxy IP with the session secret; raw client IP addresses are not stored. Reverse proxies other than Vercel must overwrite `x-real-ip` or append a trusted final address to `x-forwarded-for`.
- The default household is resolved with `households.is_default`; its seed UUID is database-only and is never hardcoded in browser code.
- No sample meals are inserted as a permanent data source. Start with an empty collection and add the household's own recipes.
- This MVP uses one shared password rather than identifying either person. When individual accounts are added, replace the shared gate with Supabase Auth and associate membership/authorization with `household_id`.

## Database relationships

- `households` is the ownership root. Each meal, weekly plan, cooking-history row, and shopping list belongs to one household.
- `meals` has many `meal_ingredients` and `meal_tags`; composite household/meal foreign keys prevent child rows from pointing across households.
- A `weekly_plans` row represents a household week. Its `planned_meals` rows point to both that plan and a meal; a unique household/date/slot constraint prevents two meals occupying the same slot.
- `cooking_history.meal_id` becomes null if its meal is deleted. A database trigger snapshots the meal, ingredients, and tags into `meal_snapshot`, preserving the historical record.
- `shopping_lists` belongs to a household and week and may link to its weekly plan. `shopping_list_items` belongs to the list and can optionally retain references to its source planned meal or recipe ingredient; deleting a recipe never removes the historical meal snapshot.
- All nine household data tables have UUID primary keys, household ownership, creation/update timestamps, and indexes for their principal household/date/relationship lookups. The separate internal rate-limit table stores keyed digests only. Database triggers maintain `updated_at` on application rows.

## Notes

Ingredient quantities are optional numeric values with separate units. The UI accepts common decimal and fractional amounts, and the generated list aggregates matching ingredient names and units without attempting unit conversion. Ingredient categories can be supplied on a recipe ingredient or inferred from common pantry/produce/protein/dairy terms.
