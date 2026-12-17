# PropertySphere — Project 13

PropertySphere is a property listings, rental-lifecycle and facility-management application prototype.

## Website modules

- **Overview:** portfolio metrics, recent inquiries and maintenance queue.
- **Discover properties:** browse sample listings, search and filter, submit an inquiry/application.
- **Owner portfolio:** create properties, inspect records and change listing status.
- **Broker CRM:** follow up inquiries and schedule site visits.
- **Applications:** review, approve or reject tenant applications; create a lease draft from an approved application.
- **Leases & rent:** draft/activate/renew demo leases, check for overlapping active leases, and record deposit schedules.
- **Maintenance:** create service requests, assign work through the sample lifecycle and resolve requests.
- **Documents:** index document metadata.
- **Payments:** simulate rent payments without moving money.
- **Analytics:** derive occupancy, rent-roll, yield illustration, overdue and maintenance metrics.
- **AI Property Copilot:** use local data-aware demo answers, or call the shared `ai_combined` gateway through the server proxy when configured.

The role selector changes the visible navigation for the owner, broker, tenant, facility-manager and admin demo perspectives. It is not an authentication or authorization boundary.

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm start
```

Open [http://localhost:8000](http://localhost:8000).

Run the automated domain tests and syntax checks:

```bash
npm test
npm run check
```

## Spreadsheet data

The working sample dataset is loaded in the browser and persisted in that browser's `localStorage`. On the Properties page, use the export/import controls to download or import CSV records. CSV opens in Microsoft Excel.

Browser data is not shared between users, profiles or devices. Export a backup before clearing browser storage. No PostgreSQL or Redis instance is required for this demo website.

## AI Combined gateway connection

The website never puts provider credentials or the gateway app key in browser JavaScript.

Configure these **server-side environment variables** on the Node web service:

- `AI_GATEWAY_URL`: base URL of the deployed AI Combined service, e.g. `https://your-ai-gateway.onrender.com`.
- `AI_APP_KEY`: PropertySphere app key registered in the Secrets service.
- `AI_MODEL`: optional provider/model value, default `openai/gpt-4o-mini`.

The Node endpoint `POST /api/ai/chat` adds a server-owned system prompt, passes the current synthetic workspace snapshot to AI Combined, and keeps the app key on the server. `GET /api/ai/status` only reports whether both gateway settings are present. The gateway must itself be deployed, the PropertySphere app registered, and an AI provider configured in the shared Secrets service.

When those settings are absent or the gateway is unavailable, the copilot explicitly uses local rule-based portfolio insights. That fallback is **not a generative AI model**.

AI Combined integration reference: [shobhit75/ai_combined](https://github.com/shobhit75/ai_combined).

## Render

The root `render.yaml` defines a Free Node web service. Connect this repository to Render as a Blueprint to deploy the same-origin AI proxy and website together. Add `AI_GATEWAY_URL` and `AI_APP_KEY` in the Render service's Environment settings after the gateway and app key exist. Do not put secrets in GitHub files.

Render's free web services can spin down after 15 minutes without inbound traffic, may take about a minute to wake, and use an ephemeral filesystem. The website therefore stores demo changes in browser storage rather than the server filesystem. This is suitable for a preview, not production hosting.

## Important implementation boundaries

This is a working browser-first prototype; it is not yet the complete 1,500-point Project 13 submission. The handbook also requires a secure Express business API, FastAPI analytics/geospatial service, PostgreSQL system of record, Redis/jobs where appropriate, JWT/session authentication and resource-level RBAC, protected document storage, sandbox integrations, Docker, CI/CD and comprehensive end-to-end/security/failure-path tests.

Current limitations are intentionally explicit:

- Demo records are synthetic and browser-local.
- The role switcher is presentation only; it does not protect data.
- Lease overlap checks run in the browser and do not provide database transaction/concurrency guarantees.
- Payment buttons create sandbox records only; no payment provider is called.
- Document screens keep metadata only; file bytes are not uploaded or stored.
- The AI copilot needs the deployed AI Combined gateway, a registered app key and a configured provider for model-powered answers. Otherwise it uses the local rules fallback.

Do not use real identity documents, personal data, legal contracts or payment details in this prototype.
