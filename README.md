# Promise Archive

Promise Archive is a local-first development repository for the Korean-language “약속 기록실” MVP. It contains a React client, a FastAPI service, and a local Supabase project; it does not provision or link a remote Supabase project.

## Prerequisites

- Node.js 22.23.1 and npm 10.9.8 (the pinned versions are declared in `.node-version` and `packageManager`)
- Docker Desktop for local Supabase services
- Python 3.12.1 and `uv` when working on `backend/`

## Topology

- `frontend/` — React/Vite client
- `backend/` — FastAPI service
- `supabase/` — local database, Auth, Storage, and test configuration
- `docs/` — product and implementation documentation

## Local commands

From the repository root:

```sh
npm ci
npm run db:start
npm run db:reset
npm run db:lint
SUPABASE_DB_URL="postgresql://..." npm run db:test
npm run db:stop
```

The database test command runs against the remote Supabase database supplied through SUPABASE_DB_URL; its test fixtures are transaction-scoped and rolled back. Run the frontend and backend commands from their respective directories once those projects are available.


### Supabase connection settings

Set backend Supabase values in `backend/.env` using `backend/.env.example`:

```dotenv
PROMISE_ARCHIVE_SUPABASE_URL=https://your-project-ref.supabase.co
PROMISE_ARCHIVE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Set frontend values in `frontend/.env` using `frontend/.env.example`:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
VITE_FASTAPI_BASE_URL=http://localhost:8000
```

Do not commit either `.env` file. The backend uses Supabase Auth/JWT and PostgREST; no MySQL connection is used.
## Environment conventions

Local environment files are intentionally untracked: `frontend/.env` and `backend/.env`. Use each application’s committed `.env.example` as its documented template when present. Never place credentials, remote project references, access tokens, or service-role keys in this repository.

## Scope exclusions

This repository does not configure a remote deployment, link a hosted Supabase project, submit a mobile app to an app store, or include store signing credentials. Any production deployment or store release is an explicit follow-up owned by the relevant account holder.

The native app currently uses the MVP bundle/application ID `com.promisearchive.app`. A store release may require migration to a user-owned bundle ID, but that decision must be made explicitly and should not be applied silently during local Capacitor sync work.
## Backend Docker

Build and run the backend locally as a container:

```powershell
npm run backend:docker:build
npm run backend:docker:run
```

The container listens on `http://localhost:8000`. Put backend Supabase settings in `backend/.env`; the run command passes that file into the container. When using the local Supabase stack from inside Docker Desktop, use `http://host.docker.internal:54321` for `PROMISE_ARCHIVE_SUPABASE_URL`.
