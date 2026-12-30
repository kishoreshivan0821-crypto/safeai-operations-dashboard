# SafeAI Operations Dashboard

A small service-usage dashboard built with React, Vite, TypeScript, and an Express API. It reads the provided `data/service-usage.json` file directly and needs no database, Docker, or external service.

## Requirements

- Node.js 20 or newer
- npm

## Run locally

```bash
npm install
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The Express API runs on port `4000`; Vite proxies `/api` requests to it. Both processes run under the single `npm run dev` command and stop together with Ctrl+C. The API compiles TypeScript before starting; restart the command after editing API source files.

## Verify and build

```bash
npm test
npm run typecheck
npm run build
```

`npm run build` creates the Vite bundle in `dist` and compiled Express files in `server/dist`. `npm start` serves both the built frontend and `/api` from one Express process on `PORT` (default `4000`).

## Deploy to Render

The `render.yaml` blueprint configures one Node web service. Render runs `npm ci && npm run build`, then `npm start`; Express serves the built frontend from `dist` and continues to serve the API under `/api`. The service uses Render's `PORT` environment variable and `/api/health` as its health check. The supplied JSON stays at `data/service-usage.json` and is loaded relative to the compiled server module.

## Dashboard behavior

- Summary cards show total requests, request-weighted error rate, and the sum of recorded USD costs for the selected filters.
- Service and region selectors and inclusive start/end dates filter the summary, request-volume chart, and service table.
- Dashboard, Services, Trends, Data Quality, and Settings have distinct hash routes; each can be refreshed directly. The Operations breadcrumb returns to Dashboard.
- The service table reports requests, errors, request-weighted error rate, mean of the available daily p95 values, maximum daily p95, cost, and whether a trend signal is elevated.
- Null `p95_ms` values display as `N/A` in records and are omitted from latency averages. They are not converted to zero or imputed.
- Exact duplicate records are identified by all source fields. One copy after the first is excluded from aggregate calculations; the source file is never rewritten. Duplicate counts and affected rows remain visible in data quality details.
- Service names are grouped case-insensitively for filtering and aggregation. Original source labels remain available and the `payments-api` / `Payments-API` variant is explicitly listed as a data quality issue.
- Negative costs are retained in totals as recorded and surfaced for review. No source values are silently corrected.
- Trend signals compare each service’s median across its first 20 available days with the median across its latest 7 available days. A signal is raised when recent p95 or error rate is more than 1.5 times its baseline. The comparison window is shown in the interface. Signals use the full dataset so the baseline remains consistent when dashboard filters change.
- CSV export contains the currently filtered service-level summary.
- Settings lets the user pick the default page for a fresh root URL and switch table density. Both preferences are stored in browser local storage and can be restored to defaults.
- The workspace and profile blocks are informational. Help and notification icons are also non-interactive because no corresponding data or actions exist in the supplied project.
- `Ctrl+K` / `Cmd+K` focuses the service filter.

## Project structure

```text
client/       React dashboard and styles
server/       Express API, data validation, and tests
data/         Supplied service-usage.json (read-only at runtime)
```

The implementation keeps the dataset in memory, uses a compact hand-built SVG for the request trend, and avoids a database and heavyweight charting or UI libraries.
