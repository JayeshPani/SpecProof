# Render API deployment

The hackathon and staging Blueprint uses Render's free web-service plan. That plan does not support a `preDeployCommand`, so its `startCommand` runs the idempotent Prisma `migrate deploy` command before starting the API. This can make a cold start take longer and is a staging limitation, not the intended production migration boundary.

Move production to a paid Render service before accepting live traffic. On that service, run Prisma migrations through `preDeployCommand` and keep `startCommand` limited to starting `@specproof/api`. Apply only backward-compatible migrations during a rolling release and verify the database restore procedure before any destructive follow-up migration.

The Blueprint creates only `specproof-api` and a private PostgreSQL 17 database in Singapore. It intentionally does not include GitHub, OpenAI, or AWS credentials, a worker, or Redis. The API derives its release identifier from Render's built-in `RENDER_GIT_COMMIT`; local and test processes use explicit non-deployment fallbacks. `SPECPROOF_WEB_ORIGIN` must be supplied through the Render Dashboard. Render generates `SPECPROOF_BFF_SECRET`; the same value must be stored only in the live Vercel project's server-side environment when the live BFF is enabled.
