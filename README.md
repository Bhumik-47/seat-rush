# SeatRush — High-Concurrency Movie & Event Ticket Booking Engine

SeatRush is a full-stack ticket booking platform built to handle opening-minute flash sales without double bookings or database lock contention. Users can browse upcoming concerts, IMAX screenings, sports, and comedy events, create accounts, reserve seats with live 5-minute holds on a 10×10 interactive arena map, complete checkout, and access digital e-tickets.

Under the hood, the engine pairs **Redis** (atomic `SET NX EX` seat locks, seatmap Hash caching, and sliding-window rate limiting) with **Apache Kafka (KRaft)** (decoupled `202 Accepted` checkout and batch persistence to **MongoDB**).

---

## Key Features

- **User Accounts & Digital Ticket Wallet:** Sign up / sign in with `scrypt`-hashed credentials and signed bearer tokens; view confirmed e-tickets with booking references (`SR-...`) in **My Tickets**.
- **Multi-Event Discovery Catalog:** Search and filter events by category (`Concert`, `Cinema`, `Sports`, `Comedy`) with live open-seat counts and tiered pricing (`VIP Front`, `Prime Center`, `Standard`).
- **Interactive 10×10 Seat Map:** Real-time color-coded availability (**Available**, **On Hold** with live 5-minute countdown timer, and **Sold**) plus one-click hold release.
- **Zero Double-Bookings Under Rush Traffic:** Atomic distributed seat locking via Redis `SET seat:{eventId}:{seatCode} {userId} NX EX 300`.
- **Event-Driven Checkout Pipeline:** `POST /api/events/:id/confirm` publishes confirmed reservations to Kafka (`ticket-bookings`) and returns `202 Accepted`; a dedicated consumer worker (`server/workers/bookingConsumer.js`) persists batches to MongoDB (`bulkWrite`), emits e-tickets to `ticket-issued`, and routes failures to `bookings-dlq`.
- **Bot & Scalper Protection:** Sliding-window Redis rate limiter (`INCR` + `EXPIRE`) throttles abusive lock bursts (`429 Too Many Requests`).

---

## Architecture

```mermaid
sequenceDiagram
    autonumber
    participant Client as React Client
    participant API as Express API
    participant Redis as Redis 7 (Locks, Cache, Rate Limit)
    participant Kafka as Apache Kafka (KRaft)
    participant Worker as bookingConsumer.js
    participant Mongo as MongoDB

    Client->>API: GET /api/events/:id/seats
    API->>Redis: HGETALL seatmap:{eventId}
    alt Cache Hit
        Redis-->>API: 100 Seat States
    else Cache Miss
        API->>Mongo: Seat.find({ eventId })
        API->>Redis: HSET seatmap:{eventId} + EXPIRE 3600
    end
    API-->>Client: 200 OK

    Client->>API: POST /api/events/:id/lock
    API->>Redis: Sliding Window INCR + EXPIRE
    API->>Redis: SET seat:{eventId}:{seatCode} {userId} NX EX 300
    API-->>Client: 200 OK (5m Hold) or 409 Conflict

    Client->>API: POST /api/events/:id/confirm
    API->>Redis: Verify lock owner & mark BOOKED
    API->>Kafka: Produce to ticket-bookings
    API-->>Client: 202 Accepted (bookingRef)

    Kafka->>Worker: eachBatch(ticket-bookings)
    Worker->>Mongo: Booking.bulkWrite + Seat.bulkWrite
    Worker->>Kafka: Emit e-ticket to ticket-issued
```

---

## Measured Load Test Results (500 Concurrent Users, 30s)

Full methodology, database audit, and latency distributions are documented in [`BENCHMARKS.md`](./BENCHMARKS.md).

| Metric | Pure MERN Baseline | Redis + Kafka Engine | Improvement |
| --- | --- | --- | --- |
| **Total Requests (30s)** | 26,560 | 125,409 | **+372.17% (4.72×)** |
| **Throughput (Avg / Peak)** | 885.34 / 1,029 req/s | 4,180.90 / 4,959 req/s | **+372.24% avg (4.72×)** |
| **p95 Latency** | 774.96 ms | 194.22 ms | **-74.94%** |
| **p99 Latency** | 1,243 ms | 275 ms | **-77.88%** |
| **Double-Locked Prime Seats (`E1`–`E10`)** | 10 / 10 (705 excess locks) | **0 / 10 (0 excess)** | **100% eliminated** |
| **Redis Cache Hit Rate** | N/A | **99.5%** | Offloaded DB reads |

---

## Tech Stack

- **Frontend (`/client`):** React 18, Vite, Tailwind CSS, Lucide Icons, Recharts
- **Backend (`/server`):** Node.js, Express, Mongoose, `ioredis`, `kafkajs`
- **Infrastructure:** MongoDB, Redis 7, Apache Kafka 3.9 (KRaft mode, no Zookeeper)
- **Load Testing:** `autocannon`

---

## Quick Start

### 1. Start Infrastructure (MongoDB, Redis, Kafka KRaft)

Using Docker Compose:
```bash
docker compose up -d
```

*(Alternatively, run local MongoDB on `27017`, Redis on `6379`, and Kafka KRaft on `9092`.)*

### 2. Configure Environment & Install Dependencies

Copy `server/.env.example` to `server/.env` if needed, then install packages:
```bash
npm --prefix server install
npm --prefix client install
```

### 3. Seed Events & Seats

Seeds 4 events with 100 seats (`A1`–`J10`) each:
```bash
npm run seed
```

### 4. Run the Application

Open three terminals (or run in background):
```bash
# 1. Start API server (http://localhost:4000)
npm --prefix server start

# 2. Start Kafka booking consumer worker
npm --prefix server run worker

# 3. Start Vite frontend (http://localhost:5173)
npm run dev:client
```

### 5. Run the Load Benchmark (Optional)

```bash
# Optimized Redis + Kafka mode
npm --prefix server run benchmark -- --mode=optimized --duration=30 --connections=500

# Baseline Pure MERN mode
npm --prefix server run benchmark -- --mode=baseline --duration=30 --connections=500
```

---

## Project Structure

```text
seat-rush/
├── docker-compose.yml               # MongoDB, Redis, and Apache Kafka (KRaft)
├── BENCHMARKS.md                    # Stage 2 & Stage 4 autocannon benchmark reports
├── client/
│   └── src/
│       ├── api/client.js            # Auth & booking API client
│       └── components/
│           ├── Navbar.jsx           # Navigation & session header
│           ├── AuthModal.jsx        # Sign Up / Sign In modal
│           ├── EventCatalog.jsx     # Event search & category filtering
│           ├── SeatGrid.jsx         # 10x10 arena seat map & pricing tiers
│           ├── SeatCell.jsx         # Individual seat status & countdown badge
│           ├── CheckoutPanel.jsx    # Hold, release, payment, and e-ticket card
│           └── MyTicketsView.jsx    # Digital ticket wallet
└── server/
    ├── src/
    │   ├── config/                  # db.js, redis.js, kafka.js
    │   ├── models/                  # Event, Seat, Booking, User, LockAudit
    │   ├── middleware/auth.js       # scrypt hashing & bearer token verification
    │   ├── services/                # optimizedService.js, rateLimiter.js, telemetryService.js
    │   ├── controllers/             # authController.js, eventController.js
    │   ├── routes/                  # authRoutes.js, eventRoutes.js
    │   ├── seed.js                  # 4-event catalog + 400 seats seeder
    │   └── index.js                 # Express server entrypoint
    ├── workers/
    │   └── bookingConsumer.js       # Kafka batch consumer -> MongoDB bulkWrite & DLQ
    └── scripts/
        └── benchmark.js             # 500-connection autocannon load test runner
```

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/signup` | Create a new user account |
| `POST` | `/api/auth/login` | Sign in and receive a bearer token |
| `GET` | `/api/auth/me` | Fetch current authenticated user |
| `GET` | `/api/events` | List events with live open-seat counts |
| `GET` | `/api/events/:id/seats` | Fetch 100-seat layout for an event |
| `POST` | `/api/events/:id/lock` | Reserve a seat for 5 minutes |
| `POST` | `/api/events/:id/unlock` | Release an active seat hold |
| `POST` | `/api/events/:id/confirm` | Confirm reservation & issue ticket (`202 Accepted`) |
| `GET` | `/api/bookings/mine` | Fetch authenticated user's digital tickets |
