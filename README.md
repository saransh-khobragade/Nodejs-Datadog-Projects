# Express + TypeScript Observability API

Express/TypeScript API with REST + GraphQL and a pluggable metrics layer (Prometheus for local Grafana, Datadog for remote).

## Start

**Option A — everything in Docker** (app + Prometheus + Grafana):

```bash
cp .env.example .env
npm run docker:up      # build + start all containers
npm run docker:down    # stop
```

**Option B — app on host** (faster hot reload) + dashboards in Docker:

```bash
npm install
npm run docker:monitoring   # Prometheus + Grafana only
npm run dev                 # app on host
```

Server runs at `http://localhost:3000` (served by an nginx load balancer in front of the app replicas).

To send metrics to a specific backend, set `METRICS_PROVIDERS` in `.env` (`prometheus`, `datadog`, or `prometheus,datadog`).

## Scaling (cluster mode)

In Docker, the `app` service runs as multiple replicas behind an nginx load balancer (`lb`), which is the only service exposed on the host (`localhost:3000`). The replica count is configurable:

```bash
APP_REPLICAS=3 npm run docker:up     # run 3 app containers (default)
APP_REPLICAS=5 npm run docker:up     # scale to 5
```

Set `APP_REPLICAS` in `.env` to make it permanent. nginx round-robins requests across replicas via Docker's embedded DNS, and Prometheus auto-discovers every replica through DNS service discovery (each shows up as a separate `instance`), so no monitoring config changes are needed when you change the count.

### Edge (nginx) metrics

The load balancer also exposes its own metrics, so you can see traffic at the edge — not just what reaches the app:

- **Prometheus**: a `nginx-exporter` sidecar reads nginx's internal `stub_status` endpoint and Prometheus scrapes it (`service="nginx-lb"`). Works out of the box with `npm run docker:up`.
- **Datadog**: the agent's nginx integration (`docker/datadog/nginx.d/conf.yaml`) scrapes the same endpoint, producing `nginx.net.*` metrics. Active only under `npm run docker:datadog`.

Both dashboards include an **nginx / Edge** row: `nginx Up`, active connections, connection states, and an **Edge vs App request rate** panel — a persistent gap (edge > app) means requests are failing before reaching the replicas.

## Where to check

| What | Where |
| --- | --- |
| Health | `GET http://localhost:3000/health` |
| REST API | `GET /api/users`, `POST /api/orders` |
| GraphQL | `POST http://localhost:3000/graphql` |
| Raw metrics | `GET http://localhost:3000/metrics` |
| Grafana dashboard | http://localhost:3001 (`admin` / `admin`) → Express API Overview |
| Prometheus | http://localhost:9090 |
| Datadog | https://app.datadoghq.com → Metrics / Dashboards |

## Local dashboards

```bash
npm run docker:up      # Prometheus + Grafana
npm run docker:down    # stop
```

## Load testing (k6)

Requires k6 (`brew install k6`). App must be running.

```bash
npm run load:smoke     # quick REST + GraphQL check
npm run load:queries   # 5 GraphQL queries at 100 RPS / 10 VUs
```

### Continuous load inside Docker

Runs a k6 container that loops with 10 concurrent users every 5s (no local k6 needed):

```bash
npm run docker:load    # app + Prometheus + Grafana + k6 load generator
npm run docker:down    # stop everything
```

Tune via env: `K6_VUS` (default 10), `K6_INTERVAL` (default 5s), `K6_DURATION` (default 720h).
