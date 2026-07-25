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
npm run db:test
npm run db:stop
```

These commands operate only on the local Supabase stack. Run the frontend and backend commands from their respective directories once those projects are available.

## Environment conventions

Local environment files are intentionally untracked: `frontend/.env` and `backend/.env`. Use each application’s committed `.env.example` as its documented template when present. Never place credentials, remote project references, access tokens, or service-role keys in this repository.

## Scope exclusions

This repository does not configure a remote deployment, link a hosted Supabase project, submit a mobile app to an app store, or include store signing credentials. Any production deployment or store release is an explicit follow-up owned by the relevant account holder.
