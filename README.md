# PropertySphere

Property listings, rental lifecycle and facility management platform (Project 13).

This repository is the first project frontend/API connected to the shared `secrets` data service and the `ai_combined` AI gateway. The PostgreSQL instance is owned by the private Secrets service and must not be given a public port or public TCP proxy.

## Architecture

- `apps/web`: Next.js App Router + TypeScript web UI. Uses an HTTP-only session cookie and a same-origin API proxy.
- `apps/api`: Express REST API. Owns user-facing JWT sessions, RBAC, request validation and service-to-service calls.
- `apps/analytics`: FastAPI service for occupancy, rental yield, arrears, maintenance cost, valuation indicators and geospatial distance.
- `secrets` repository: private PostgreSQL-backed data service and application-scoped PropertySphere relational API.
- `ai_combined` repository: shared model gateway. PropertySphere reaches it through the Express API; provider keys remain server-side.

The browser never receives a Secrets app key, internal service token, AI provider key, or database URL.

## Run locally

1. Clone `shobhit75/secrets`, configure its `.env` using its README, and start it first. Its Compose file keeps PostgreSQL private and does not publish port 5432.
2. Create the Docker network once: `docker network create shared-backend`.
3. Start the Secrets stack, then configure the PropertySphere variables in this repository's `.env`.
4. Run `docker compose up --build` from this repository.
5. Open `http://localhost:3000`. The Express API is exposed on `http://localhost:8080` for local development; analytics is internal-only.

The Secrets API must be attached to the same private Docker network and be reachable by its service name (normally `http://secrets-api:8000`). Never publish the database port.

## Required environment

See `.env.example`. Use a unique random `JWT_SECRET`, the PropertySphere application ID and app key created in Secrets, and the internal service token configured in Secrets. Use different random secrets for all three credentials. Do not commit a real `.env`.

## API

- `GET /healthz`, `GET /health/ready`
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`
- `GET /api/v1/property/listings`
- `GET|POST /api/v1/property/properties`
- `POST /api/v1/property/properties/:id/units`
- `POST /api/v1/property/listings`
- `POST /api/v1/property/listings/:id/{inquiries|visits|applications}`
- `GET|POST /api/v1/property/leases`, `POST /api/v1/property/leases/:id/activate`
- `GET|POST /api/v1/property/maintenance`
- `POST /api/v1/ai/chat`
- `POST /api/v1/analytics/metrics`, `POST /api/v1/analytics/nearby`

## Security boundaries and current scope

- User-facing Express routes require signed JWT sessions and role checks.
- Secrets application keys and internal tokens are server-only environment variables.
- Property records are scoped to the PropertySphere app ID inside Secrets.
- Lease create/activate operations lock the unit and reject overlapping pending/active date ranges.
- Public listing search returns only published listings.
- Payments, document object uploads, notifications, e-signatures and maps remain sandbox/integration work; this repository does not pretend to process real money or legally bind signatures.
- Admin/facility-manager provisioning is intentionally not open self-registration. Use a controlled administrative process before assigning privileged roles.

## Tests

`npm test` runs the API unit tests. `npm run test:analytics` runs FastAPI tests. The Docker stack includes health checks and private service networking. See `docs/architecture.md` and `docs/assessment-map.md`.
