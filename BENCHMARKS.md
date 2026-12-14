# SeatRush Performance & Concurrency Benchmarks

> Measured on Windows local environment (`Node.js v24.16.0`, `MongoDB 8.3`) using `autocannon` with **500 concurrent connections** over **30 seconds**, alternating `GET /api/events/:id/seats` and `POST /api/events/:id/lock` across prime center seats `E1`–`E10`.

---

## Stage 2: Baseline Pure MERN Results

**Test Command:**
```bash
npm --prefix server run benchmark -- --mode=baseline --duration=30 --connections=500
```

**Measured Metrics (`X-Architecture-Mode: baseline`):**

| Metric | Measured Value |
| --- | --- |
| **Total Requests (30s)** | 26,560 |
| **Throughput (Requests/sec)** | **885.34 req/s** (Peak: 1,029 req/s) |
| **Data Throughput** | 10.46 MB/s |
| **p50 Latency** | **543 ms** (exact: 543.54 ms) |
| **p95 Latency** | **774.96 ms** |
| **p99 Latency** | **1,243 ms** (exact: 1,243.17 ms) |
| **Mean / Max Latency** | 557.94 ms / 1,873 ms |
| **HTTP 200 OK** | 14,118 (53.16%) |
| **HTTP 409 Conflict Rate** | **12,442 (46.84%)** |
| **HTTP 5xx / Socket Errors** | 0 (0.00%) |
| **Double-Locked Prime Seats** | **10 / 10 seats (`E1`–`E10`)** |
| **Total Lock Grants vs. Expected** | **715 granted** vs. 10 expected (**705 excess locks**) |
| **Double-Booked Seats (`Booking`)** | 0 (lock-only workload) |

### Database Race-Condition Audit (`LockAudit` Collection)

Every single prime seat (`E1`–`E10`) suffered severe TOCTOU (Time-of-Check to Time-of-Use) race conditions caused by non-atomic `Seat.findOne()` -> check -> `seat.save()` cycles in MongoDB:

| Seat | Total Lock Grants | Distinct Users Granted Lock |
| --- | --- | --- |
| `E1` | 72 | 47 |
| `E2` | 72 | 47 |
| `E3` | 73 | 47 |
| `E4` | 72 | 47 |
| `E5` | 71 | 46 |
| `E6` | 71 | 45 |
| `E7` | 71 | 45 |
| `E8` | 71 | 46 |
| `E9` | 71 | 46 |
| `E10` | 71 | 46 |

### Identified Bottlenecks
1. **Unindexed / Repeated Full-Grid Reads:** Every `GET /api/events/:id/seats` scans and sorts 100 MongoDB seat documents on disk/WiredTiger under high concurrency, inflating p95/p99 latency to **774.96 ms / 1,243 ms** and capping throughput at **885.34 req/s**.
2. **Non-Atomic Read-Modify-Write Locking:** Multiple concurrent `POST /lock` requests read `status: 'AVAILABLE'` before the first `save()` completes, granting locks to **45–47 distinct users per seat**.
3. **No Bot / Rate-Limit Protection:** All 500 connections hammer the database directly without edge rate limiting.
