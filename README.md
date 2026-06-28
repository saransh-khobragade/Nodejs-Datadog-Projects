# Event-Driven Observability Pipeline

An npm-workspaces monorepo: an Express/TypeScript API (REST + GraphQL) fronting an asynchronous event pipeline across Postgres, Redis, Kafka, RabbitMQ, and S3 (MinIO) — all wired into a pluggable metrics layer (Prometheus for local Grafana, Datadog for remote).

## Architecture

```
k6 -> nginx lb -> service-a (HTTP, N replicas)
                    |-- (sync)  INSERT order into Postgres  --> 201 response
                    `-- (async) cache in Redis + produce Kafka "orders.created.{pipelineId}"
                                   -> service-c (Kafka consumer per pipeline)
                                        enrich via Redis + publish RabbitMQ "orders.enriched.{pipelineId}"
                                          -> service-d (RabbitMQ consumer per pipeline)
                                               UPDATE Postgres status + dump JSON to S3/MinIO
```

`service-a` returns the HTTP response right after its Postgres transaction commits; everything from Kafka onward happens asynchronously.

**Multiple pipelines:** By default there are **3 independent pipelines** (`PIPELINE_COUNT=3`), each with its own Kafka topic and RabbitMQ queue. Pass `"pipeline": 0|1|2` in `POST /api/orders` to target a specific one; omit it to round-robin.

### Layout

```
packages/observability   shared pluggable metrics layer (@app/observability)
packages/shared          instrumented clients: db, cache, kafka, rabbit, storage (@app/shared)
services/service-a       REST + GraphQL API (pipeline entry)
services/service-c       Kafka consumer -> RabbitMQ producer
services/service-d       RabbitMQ consumer -> Postgres + S3
```

## Start

**Option A — everything in Docker** (app + Prometheus + Grafana):

```bash
cp .env.example .env
npm run docker:up      # build + start all containers
npm run docker:down    # stop
```

**Option B — service-a on host** (faster hot reload) + infra/dashboards in Docker:

```bash
npm install
npm run build                 # build workspace packages first (@app/*)
docker compose up -d postgres redis kafka prometheus grafana
PG_HOST=localhost REDIS_HOST=localhost KAFKA_BROKERS=localhost:9092 npm run dev:a
```

In Docker, `service-a` runs behind an nginx load balancer at `http://localhost:3000`. The full pipeline (Kafka -> service-c -> RabbitMQ -> service-d -> S3) only runs with `npm run docker:up`.

To send metrics to a specific backend, set `METRICS_PROVIDERS` in `.env` (`prometheus`, `datadog`, or `prometheus,datadog`).

## Scaling

Two independent knobs:

| Variable | Controls | Default |
| --- | --- | --- |
| `PIPELINE_COUNT` | Number of **separate** async pipelines (each with its own Kafka topic + RabbitMQ queue) | `3` |
| `APP_REPLICAS` | Number of **service-a** HTTP replicas behind nginx | `3` |

```bash
PIPELINE_COUNT=3 APP_REPLICAS=3 npm run docker:up   # 3 pipelines + 3 API replicas (default)
PIPELINE_COUNT=5 npm run docker:up                # 5 isolated pipelines, topics orders.created.0..4
```

Prometheus auto-discovers every service-a replica via DNS service discovery.

### Edge (nginx) metrics

The load balancer also exposes its own metrics, so you can see traffic at the edge — not just what reaches the app:

- **Prometheus**: a `nginx-exporter` sidecar reads nginx's internal `stub_status` endpoint and Prometheus scrapes it (`service="nginx-lb"`). Works out of the box with `npm run docker:up`.
- **Datadog**: the agent's nginx integration (`docker/datadog/nginx.d/conf.yaml`) scrapes the same endpoint, producing `nginx.net.*` metrics. Active only under `npm run docker:datadog`.

Both the **Nginx (Edge)** dashboard and **Service A (API)** dashboard include edge-vs-app comparison panels — a persistent gap (edge > app) means requests are failing before reaching the replicas.

## Dashboards

Grafana auto-loads dashboards from `docker/grafana/dashboards/` into three folders:

| Folder | Dashboard | What it covers |
| --- | --- | --- |
| **Services** | Services Overview | Cross-service health: messaging, DB, storage, runtime for service-a/c/d |
| **Services** | Service A (API) | HTTP, GraphQL, business metrics, replica load, Node.js runtime |
| **Infrastructure** | Kafka | Consumer lag, broker stats, app produce/consume |
| **Infrastructure** | RabbitMQ (Queues) | Queue depth, consumers, app produce/consume |
| **Infrastructure** | Postgres | Connections, transactions, app query time/errors |
| **Infrastructure** | Redis | Memory, hit ratio, app cache operations |
| **Infrastructure** | S3 (MinIO) | Capacity, request rate, app upload metrics |
| **Infrastructure** | Nginx (Edge) | Connections, request rate, edge vs app |
| **Pipeline** | Pipeline | End-to-end funnel, backlog, stage latency, errors |

Datadog equivalents live in `docker/datadog/` — import via **Dashboards → New Dashboard → Import JSON**.

## Metrics reference

Every service exposes metrics at `/metrics` (Prometheus format). The same canonical names are sent to Datadog when `METRICS_PROVIDERS=datadog`. All app metrics carry `service`, `env`, and `instance` labels automatically.

**Naming:** canonical names use dots (`http.requests`). Prometheus converts them to underscores (`http_requests_total`). Datadog keeps the dot form.

---

### HTTP (service-a)

| Metric | Type | Labels | What it measures | How it helps |
| --- | --- | --- | --- | --- |
| `http.requests` | counter | `method`, `status`, `route` | Total HTTP requests received | Track traffic volume and spot spikes or drops. Break down by route to find hot endpoints. |
| `http.response_time` | histogram | `method`, `status`, `route` | End-to-end HTTP handler duration (ms) | Detect slow routes before users complain. Compare p50 vs p95 to spot tail latency. High p95 on `POST /api/orders` means the sync Postgres txn is slow. |
| `http.active_requests` | gauge | `method` | Requests currently being handled | Rising count under load = backpressure building. If it climbs without dropping, replicas may be saturated. |
| `http.errors` | counter | `method`, `route`, `status`, `type` | 4xx/5xx responses | Separate client errors (`4xx`) from server failures (`5xx`). Spike on a single route pinpoints a broken handler. |
| `http.request_size` | histogram | `method`, `route` | Request body size (bytes) | Unusually large payloads can explain latency or memory pressure. Watch for abuse or accidental bulk uploads. |
| `http.response_size` | histogram | `method`, `route`, `status` | Response body size (bytes) | Large responses increase bandwidth and serialization cost. Useful when optimizing list endpoints. |

---

### GraphQL (service-a)

| Metric | Type | Labels | What it measures | How it helps |
| --- | --- | --- | --- | --- |
| `graphql.operations` | counter | `operation`, `type`, `status` | GraphQL operations executed | See which queries/mutations are popular and whether they succeed. |
| `graphql.operation_time` | histogram | `operation`, `type` | Full operation duration (ms) | Find slow queries at the operation level (e.g. `Products` vs `Orders`). |
| `graphql.field_time` | histogram | `parentType`, `field` | Per-resolver field duration (ms) | Pinpoint expensive resolvers — a high p95 on `Product.price` means that field logic or downstream call is slow. |
| `graphql.active_operations` | gauge | — | In-flight GraphQL operations | Same idea as `http.active_requests` but for GraphQL concurrency. |
| `graphql.errors` | counter | `operation`, `type`, `phase` | Operations that returned errors | `phase=validation` = bad query syntax; `phase=execution` = resolver/runtime failure. Tells you where to look first. |

---

### Business / API (service-a)

| Metric | Type | Labels | What it measures | How it helps |
| --- | --- | --- | --- | --- |
| `api.users.fetched` | counter | `source` | User list fetches (`rest` or `graphql`) | Track read-side usage of the users domain. |
| `api.products.fetched` | counter | `source` | Product list/item fetches | Same for products — useful for capacity planning on catalog reads. |
| `api.orders.created` | counter | `currency`, `pipeline` | Orders accepted synchronously | **Primary business throughput metric.** Break down by `pipeline` to see load balance across the 3 async pipelines. Drop here but high nginx rate = orders failing at the DB txn stage. |
| `api.order_value` | histogram | `currency`, `source` | Monetary value of created orders | Revenue proxy — `rate(api_order_value_sum)` gives revenue/s. p95 shows typical order size distribution. |

---

### Messaging (service-a, service-c, service-d)

| Metric | Type | Labels | What it measures | How it helps |
| --- | --- | --- | --- | --- |
| `messaging.produced` | counter | `system`, `destination`, `status` | Messages sent to Kafka or RabbitMQ | Track async hand-offs. `system=kafka, destination=orders.created.0` = service-a publishing to pipeline 0. `status=error` = broker connectivity or serialization failure. |
| `messaging.consumed` | counter | `system`, `source`, `status` | Messages read from Kafka or RabbitMQ | Confirms downstream services are keeping up. If produce rate >> consume rate, backlog is growing. |
| `messaging.processing_time` | histogram | `system`, `source` | Time to handle one message (ms) | Per-message handler latency in service-c/d. High p95 on `source=orders.created.1` means pipeline 1 enrichment is slow. |
| `messaging.produce_time` | histogram | `system`, `destination` | Time to send a message to the broker (ms) | Kafka/RabbitMQ **send** latency (distinct from consume processing). High values = broker overload or network issues before the message even enters the queue. |
| `pipeline.queue_wait` | histogram | `system`, `pipeline` | Time a message sat in the broker before a consumer picked it up (ms) | **Separates queue backlog from handler slowness.** Measured as `now − createdAt` (Kafka) or `now − enrichedAt` (RabbitMQ). Rising p95 with flat `messaging.processing_time` = consumers are fine but can't keep up with volume. |
| `pipeline.e2e_time` | histogram | `pipeline` | Total async duration from `createdAt` to `processedAt` (ms) | **The pipeline SLO metric** — how long after the HTTP 201 until the order lands in S3. Use for end-to-end latency alerts per pipeline. |

**Pipeline topic/queue mapping:**

| Pipeline | Kafka topic (`destination` / `source`) | RabbitMQ queue |
| --- | --- | --- |
| 0 | `orders.created.0` | `orders.enriched.0` |
| 1 | `orders.created.1` | `orders.enriched.1` |
| 2 | `orders.created.2` | `orders.enriched.2` |

---

### Database (service-a, service-d)

| Metric | Type | Labels | What it measures | How it helps |
| --- | --- | --- | --- | --- |
| `db.query_time` | histogram | `operation`, `table`, `status` | Single-statement query duration (ms) | service-d `UPDATE` status writes. Not used for the sync order insert (see `db.transaction_time`). |
| `db.transaction_time` | histogram | `operation`, `table`, `status` | Explicit BEGIN→COMMIT/ROLLBACK duration (ms) | **Sync HTTP critical path** — `insertOrder` on service-a runs inside a transaction; this duration directly affects `POST /api/orders` response time before the 201 is returned. Compare p95 to `http.response_time` on the same route. |
| `db.errors` | counter | `operation`, `table` | Failed queries | Connection issues, constraint violations, or schema problems. Spike on `insert/orders` blocks order creation. |

---

### Cache (service-a, service-c)

| Metric | Type | Labels | What it measures | How it helps |
| --- | --- | --- | --- | --- |
| `cache.requests` | counter | `operation`, `result` | Redis GET/SET outcomes | `result=hit/miss` on GET shows cache effectiveness. `result=error` = Redis unreachable. service-c SETs enriched orders; low hit rate may be fine if orders are mostly write-once. |

---

### Storage (service-d)

| Metric | Type | Labels | What it measures | How it helps |
| --- | --- | --- | --- | --- |
| `storage.uploads` | counter | `bucket`, `status` | S3/MinIO PUT operations | **End of pipeline confirmation** — every successful upload means one order completed the full async journey. `status=error` = MinIO down or credentials wrong. |
| `storage.upload_time` | histogram | `bucket` | Upload duration (ms) | Slow uploads may indicate MinIO disk pressure or network issues. Objects land at `pipeline-{id}/orders/{orderId}.json`. |

---

### Application health (all services)

| Metric | Type | Labels | What it measures | How it helps |
| --- | --- | --- | --- | --- |
| `app.uptime_seconds` | gauge | — | Process uptime per replica (seconds) | Drops to ~0 when a replica restarts. Compare across instances to detect crash loops. |
| `app.info` | gauge | `version`, `runtime` | Build metadata (always 1) | Identify which version/runtime each replica is running. |

---

### Node.js runtime (auto-collected, all services)

Collected automatically by `prom-client` on every `/metrics` scrape. Visible on the **Service A (API)** and **Services Overview** dashboards.

| Prometheus metric | What it measures | How it helps |
| --- | --- | --- |
| `process_cpu_seconds_total` | CPU time consumed | High rate on one replica = uneven load or hot loop. Compare across replicas after scaling. |
| `process_resident_memory_bytes` | RSS memory | Memory leak detection — steady climb over hours without traffic increase is a red flag. |
| `nodejs_heap_size_used_bytes` | V8 heap used | Separate from RSS; GC pressure shows here before OOM. |
| `nodejs_eventloop_lag_p99_seconds` | Event loop delay (p99) | **Key Node.js health signal.** High lag = CPU-bound work or blocking I/O stalling the loop. Requests queue up even if CPU looks fine. |
| `nodejs_gc_duration_seconds_sum` | Time spent in GC | Frequent/long GC pauses cause latency spikes. Correlate with heap growth. |
| `nodejs_active_handles_total` | Open libuv handles (sockets, timers) | Steady climb without traffic = connection/handle leak. |

---

### Infrastructure (exporters)

These come from sidecar exporters and infra integrations, not application code. Scraped by Prometheus; available in Datadog when the matching integration is enabled.

#### Nginx (edge)

| Metric | What it measures | How it helps |
| --- | --- | --- |
| `nginx_up` | Exporter can reach nginx | 0 = load balancer down or misconfigured — nothing reaches the app. |
| `nginx_http_requests_total` | Total requests nginx handled | Compare to `http.requests` — edge > app means requests fail at the LB (502/504). |
| `nginx_connections_active` | Current open connections | Capacity planning for keep-alive and concurrent clients. |
| `nginx_connections_reading/writing/waiting` | Connection state breakdown | High `waiting` = idle keep-alive (normal). High `reading` with low app throughput = clients sending slowly. |

#### Kafka (kafka-exporter)

| Metric | What it measures | How it helps |
| --- | --- | --- |
| `kafka_brokers` | Number of live brokers | Should be 1 in dev; 0 = Kafka down, nothing flows past service-a. |
| `kafka_consumergroup_lag` | Messages behind per group/topic | **Primary backlog signal for async stage 1.** Non-zero lag on `enrichment-0` means service-c is falling behind on pipeline 0. |
| `kafka_topic_partitions` | Partitions per topic | Sanity check that topics exist after first produce. |

#### RabbitMQ (prometheus plugin)

| Metric | What it measures | How it helps |
| --- | --- | --- |
| `rabbitmq_queue_messages_ready` | Messages waiting in queue | **Primary backlog signal for async stage 2.** Growing count on `orders.enriched.1` = service-d can't keep up. |
| `rabbitmq_queue_messages_unacked` | Delivered but not acked | Stuck consumers or slow handlers — messages are in-flight but not done. |
| `rabbitmq_queue_consumers` | Consumers per queue | Should be ≥ 1 per queue. 0 = service-d not connected, messages pile up. |

#### Postgres (postgres-exporter)

| Metric | What it measures | How it helps |
| --- | --- | --- |
| `pg_up` | Exporter can reach Postgres | 0 = DB down; all sync order creation fails immediately. |
| `pg_stat_database_numbackends` | Active connections | Pool exhaustion shows here before timeouts. Compare to app `db.query_time` spikes. |
| `pg_stat_database_xact_commit/rollback` | Transaction rate | High rollback rate = constraint errors or app bugs in txn logic. |
| `pg_database_size_bytes` | Database disk usage | Growth rate over time; plan storage before it becomes urgent. |

#### Redis (redis-exporter)

| Metric | What it measures | How it helps |
| --- | --- | --- |
| `redis_up` | Exporter can reach Redis | 0 = cache unavailable; service-a/c still work but lose caching. |
| `redis_memory_used_bytes` | Memory consumption | Approaching max = evictions or OOM. |
| `redis_keyspace_hits/misses` | Server-level cache hits | Complements app `cache.requests` with Redis-side view. |

#### MinIO / S3

| Metric | What it measures | How it helps |
| --- | --- | --- |
| `minio_cluster_capacity_usable_*` | Total/free storage | Plan capacity before uploads start failing. |
| `minio_s3_requests_total` | S3 API call rate | Correlate with `storage.uploads` — infra vs app view of the same activity. |
| `minio_s3_requests_errors_total` | Failed S3 calls | Permission, disk full, or network errors at the storage layer. |

---

### End-to-end: what to watch when debugging

| Symptom | Metrics to check first |
| --- | --- |
| Slow API responses | `http.response_time`, `db.transaction_time{operation=insert}`, `nodejs_eventloop_lag_p99_seconds` |
| Orders created but never reach S3 | `messaging.produced{system=kafka}` → `messaging.consumed` → rabbitmq → `storage.uploads`. Also check `pipeline.e2e_time` p95 and `pipeline.queue_wait` for growing backlog |
| One pipeline slower than others | `api.orders.created{pipeline=N}`, `kafka_consumergroup_lag{topic=orders.created.N}`, `rabbitmq_queue_messages_ready{queue=orders.enriched.N}` |
| Traffic but app sees nothing | `nginx_http_requests_total` vs `http.requests` — gap means LB-level failure |
| Replica crash loop | `app.uptime_seconds` drops, `up{job="express-api"}` flaps, container restart count in Docker |
| Memory leak | `process_resident_memory_bytes` and `nodejs_heap_size_used_bytes` climbing over time per instance |

## Where to check

| What | Where |
| --- | --- |
| Health | `GET http://localhost:3000/health` |
| REST API | `GET /api/users`, `POST /api/orders` |
| GraphQL | `POST http://localhost:3000/graphql` |
| Raw metrics | `GET http://localhost:3000/metrics` |
| Grafana dashboards | http://localhost:3001 (`admin` / `admin`) → see [Dashboards](#dashboards) |
| Prometheus | http://localhost:9090 |
| RabbitMQ UI | http://localhost:15672 (`guest` / `guest`) |
| MinIO console | http://localhost:9001 (`minioadmin` / `minioadmin`) → `orders` bucket |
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
npm run load:pipeline  # POST orders to drive the full async pipeline
```

### Continuous load inside Docker

Runs a k6 container that loops with 10 concurrent users every 5s (no local k6 needed):

```bash
npm run docker:load    # app + Prometheus + Grafana + k6 load generator
npm run docker:down    # stop everything
```

Tune via env: `K6_VUS` (default 10), `K6_INTERVAL` (default 5s), `K6_DURATION` (default 720h).
