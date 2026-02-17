# Airport Ride Pooling Backend System

A smart airport ride pooling backend system that groups passengers into shared cabs while optimizing routes and pricing.

## Features

- **Passenger Pooling**: Groups passengers traveling in similar directions
- **Constraint Handling**: Respects luggage and seat capacity limits
- **Route Optimization**: Minimizes total travel distance using nearest-neighbor heuristic
- **Detour Tolerance**: Ensures no passenger exceeds their acceptable detour limit
- **Real-time Cancellations**: Handles cancellations with pool reorganization
- **Dynamic Pricing**: Surge pricing based on demand/supply with pool discounts
- **Concurrency Safe**: Distributed locks prevent race conditions
- **High Performance**: Designed for 10K concurrent users, 100 RPS, <300ms latency

## Tech Stack

- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL with PostGIS extension
- **Cache/Locks**: Redis
- **Documentation**: Swagger/OpenAPI

## Architecture
```
┌─────────────────────────────────────────────────────────────┐
│                      API Gateway                             │
│              (Rate Limiting, Validation)                     │
└─────────────────────────────┬───────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
┌───────────────┐   ┌─────────────────┐   ┌─────────────────┐
│  Ride Request │   │   Matching      │   │   Pricing       │
│    Service    │   │    Engine       │   │   Service       │
└───────────────┘   └─────────────────┘   └─────────────────┘
        │                     │                     │
        └─────────────────────┼─────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
┌───────────────┐   ┌─────────────────┐   ┌─────────────────┐
│    Redis      │   │   PostgreSQL    │   │    PostGIS      │
│   (Locks,     │   │   (Persistent   │   │   (Spatial      │
│    Cache)     │   │    Storage)     │   │    Queries)     │
└───────────────┘   └─────────────────┘   └─────────────────┘
```

## Algorithm

### Matching Algorithm (Simplified Alonso-Mora Approach)

**Complexity Analysis:**
- Build Shareability Graph: O(R²) where R = number of pending requests
- Generate Feasible Pools: O(R^k) where k = max passengers per cab (typically 4)
- Assignment: O(P × C) where P = pools, C = cabs
- Overall per cycle: O(R² + R^k + P×C)

**Steps:**
1. **Shareability Graph**: Find which requests can share a ride based on:
   - Pickup proximity (within search radius)
   - Combined capacity (seats + luggage)
   - Detour tolerance compatibility

2. **Clique Detection**: Find groups of mutually shareable requests

3. **Pool Generation**: For each clique, generate feasible pools:
   - Optimize route using nearest-neighbor heuristic
   - Validate all constraints
   - Calculate pool score

4. **Assignment**: Greedily assign best pools to available cabs:
   - Score based on distance, utilization, savings
   - Use distributed locks to prevent conflicts

### Data Structures

- **Geohash**: For fast spatial partitioning and nearby queries
- **R-tree (PostGIS GIST)**: For efficient spatial indexing
- **Priority ordering**: Pools sorted by score for greedy assignment

## Low Level Design

### Class Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                                   CONTROLLERS                                    │
├─────────────────┬─────────────────┬─────────────────┬─────────────────┬─────────┤
│ PassengerCtrl   │ CabController   │ RideRequestCtrl │ PoolController  │PricingC │
│ ─────────────   │ ─────────────   │ ───────────────  │ ──────────────  │─────────│
│ +create()       │ +register()     │ +create()       │ +getPool()      │+estimate│
│ +getById()      │ +getAvailable() │ +getById()      │ +updateStatus() │+surge() │
│                 │ +getNearby()    │ +cancel()       │ +triggerMatch() │+breakdown│
│                 │ +updateLoc()    │ +getPending()   │                 │         │
└────────┬────────┴────────┬────────┴────────┬────────┴────────┬────────┴────┬────┘
         │                 │                 │                 │             │
         ▼                 ▼                 ▼                 ▼             ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                                    SERVICES                                      │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐          │
│  │  GeoService      │    │  RedisService    │    │  PricingService  │          │
│  │  ────────────    │    │  ────────────    │    │  ──────────────  │          │
│  │ -EARTH_RADIUS    │    │ -client: Redis   │    │ -baseFare: number│          │
│  │ +haversine()     │    │ +acquireLock()   │    │ -ratePerKm: num  │          │
│  │ +encode()        │    │ +releaseLock()   │    │ +calculate()     │          │
│  │ +decode()        │    │ +get/set/del()   │    │ +getSurge()      │          │
│  │ +getBounds()     │    │ +withLock()      │    │ +getDiscount()   │          │
│  └──────────────────┘    └──────────────────┘    └──────────────────┘          │
│                                                                                  │
│  ┌────────────────────────────────────────────────────────────────────────┐     │
│  │                         MatchingService                                 │     │
│  │  ──────────────────────────────────────────────────────────────────    │     │
│  │  -isRunning: boolean                                                   │     │
│  │  -interval: number                                                     │     │
│  │  +start()  +stop()  +runMatchingCycle()  +getStatus()                 │     │
│  │                                                                        │     │
│  │  ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐         │     │
│  │  │ShareabilityServ │ │   PoolService   │ │AssignmentService│         │     │
│  │  │ ─────────────── │ │ ─────────────── │ │ ─────────────── │         │     │
│  │  │+buildGraph()    │ │+generatePools() │ │+assignPools()   │         │     │
│  │  │+canShare()      │ │+optimizeRoute() │ │+scorePool()     │         │     │
│  │  │+findCliques()   │ │+validatePool()  │ │+selectBest()    │         │     │
│  │  └─────────────────┘ └─────────────────┘ └─────────────────┘         │     │
│  └────────────────────────────────────────────────────────────────────────┘     │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
         │                 │                 │                 │             
         ▼                 ▼                 ▼                 ▼             
┌─────────────────────────────────────────────────────────────────────────────────┐
│                                     MODELS                                       │
├─────────────────┬─────────────────┬─────────────────┬───────────────────────────┤
│ PassengerModel  │ CabModel        │ RideRequestModel│ PoolGroupModel            │
│ ──────────────  │ ──────────────  │ ────────────────│ ──────────────            │
│ +id: UUID       │ +id: UUID       │ +id: UUID       │ +id: UUID                 │
│ +name: string   │ +driverName     │ +passengerId    │ +cabId: UUID              │
│ +phone: string  │ +driverPhone    │ +pickup: Point  │ +status: PoolStatus       │
│ +email: string  │ +licensePlate   │ +dropoff: Point │ +optimizedRoute: Point[]  │
│ +createdAt      │ +location: Point│ +status         │ +totalDistance: number    │
│                 │ +totalSeats     │ +passengerCount │ +members: PoolMember[]    │
│ +create()       │ +luggageCapacity│ +luggageCount   │                           │
│ +findById()     │ +status         │ +maxDetour      │ +create()                 │
│ +findByPhone()  │ +version        │ +version        │ +findById()               │
│                 │                 │                 │ +addMember()              │
│                 │ +create()       │ +create()       │ +updateStatus()           │
│                 │ +findAvailable()│ +findPending()  │ +removeMember()           │
│                 │ +findNearby()   │ +updateStatus() │                           │
│                 │ +updateLocation │ +cancel()       │                           │
└─────────────────┴─────────────────┴─────────────────┴───────────────────────────┘
         │                 │                 │                 │
         ▼                 ▼                 ▼                 ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              DATA LAYER                                          │
├─────────────────────────────────────┬───────────────────────────────────────────┤
│         PostgreSQL + PostGIS        │              Redis                         │
│  ─────────────────────────────────  │  ───────────────────────────────────────  │
│  • passengers table                 │  • Distributed locks (SETNX)              │
│  • cabs table (with GIST index)     │  • Surge cache                            │
│  • ride_requests table              │  • Session data                           │
│  • pool_groups table                │  • Rate limiting counters                 │
│  • pool_members table               │                                           │
└─────────────────────────────────────┴───────────────────────────────────────────┘
```

### Design Patterns Used

| Pattern | Where Used | Purpose |
|---------|------------|---------|
| **Repository Pattern** | All Model classes (`PassengerModel`, `CabModel`, etc.) | Abstracts database operations, provides clean data access interface, enables easy testing with mocks |
| **Service Layer Pattern** | `MatchingService`, `PricingService`, `GeoService` | Encapsulates business logic separate from controllers, promotes reusability |
| **Strategy Pattern** | `PricingService` (surge calculation) | Allows different pricing strategies (surge, discount) to be applied dynamically |
| **Singleton Pattern** | `RedisService`, Database connection pool | Ensures single instance of expensive resources (connections) across the application |
| **Facade Pattern** | `MatchingService` orchestrating `ShareabilityService`, `PoolService`, `AssignmentService` | Provides simplified interface to complex matching subsystem |
| **Observer Pattern** | Matching engine cycle triggering pool updates | Decouples request creation from pool assignment notifications |
| **Template Method Pattern** | Base validation in controllers | Defines skeleton of request validation, letting subclasses override specific steps |
| **Builder Pattern** | Pool creation with multiple optional parameters | Constructs complex `PoolGroup` objects step by step |
| **Unit of Work Pattern** | Database transactions in pool assignment | Maintains list of affected objects and coordinates writing out changes atomically |
| **Optimistic Locking Pattern** | Version fields on `Cab` and `RideRequest` | Prevents lost updates in concurrent scenarios without blocking reads |

### Class Relationships

```
┌─────────────┐         ┌─────────────┐
│  Passenger  │ 1     * │ RideRequest │
│             │─────────│             │
└─────────────┘         └──────┬──────┘
                               │ *
                               │
                               │ 1
                        ┌──────┴──────┐
                        │ PoolMember  │
                        │             │
                        └──────┬──────┘
                               │ *
                               │
                               │ 1
┌─────────────┐         ┌──────┴──────┐
│    Cab      │ 1     * │  PoolGroup  │
│             │─────────│             │
└─────────────┘         └─────────────┘

Legend:
  1 ──── * : One-to-Many relationship
  1 ──── 1 : One-to-One relationship
```

### Key Interfaces

```typescript
// Core domain interfaces
interface IPassenger {
  id: string;
  name: string;
  phone: string;
  email?: string;
}

interface ICab {
  id: string;
  driverName: string;
  location: Point;
  totalSeats: number;
  luggageCapacity: number;
  status: CabStatus;
  version: number;
}

interface IRideRequest {
  id: string;
  passengerId: string;
  pickup: Point;
  dropoff: Point;
  passengerCount: number;
  luggageCount: number;
  maxDetourTolerance: number;
  status: RequestStatus;
  version: number;
}

interface IPoolGroup {
  id: string;
  cabId: string;
  status: PoolStatus;
  optimizedRoute: Point[];
  members: IPoolMember[];
}

// Service interfaces
interface IMatchingService {
  start(): void;
  stop(): void;
  runMatchingCycle(): Promise;
  getStatus(): MatchingStatus;
}

interface IPricingService {
  calculateFare(distance: number, poolSize: number): PriceBreakdown;
  getSurgeMultiplier(): Promise;
  getPoolDiscount(poolSize: number): number;
}

interface ILockService {
  acquireLock(key: string, ttl: number): Promise;
  releaseLock(key: string): Promise;
  withLock(key: string, fn: () => Promise): Promise;
}
```


## Database Schema
```
passengers (id, name, phone, email)
     │
     ▼
ride_requests (id, passenger_id, pickup, dropoff, status, constraints)
     │
     ▼
pool_members (id, pool_group_id, ride_request_id, pricing)
     │
     ▼
pool_groups (id, cab_id, route, status)
     │
     ▼
cabs (id, driver, location, capacity, status)
```

### Key Indexes

- `idx_cabs_location`: GIST index on geography for spatial queries
- `idx_cabs_status`: Partial index for available cabs
- `idx_requests_pending`: Composite index for matching queries
- `idx_requests_pickup`: GIST index for pickup location queries

## Dynamic Pricing Formula
```
Final_Price = (Base_Fare + Distance × Rate_Per_Km) 
              × Surge_Multiplier 
              × (1 - Pool_Discount) 
              - Detour_Compensation

Where:
- Base_Fare = ₹50
- Rate_Per_Km = ₹12
- Surge_Multiplier = f(demand/supply) ranging 1.0 to 3.0
- Pool_Discount = 10% per additional passenger (max 30%)
- Detour_Compensation = 50% of detour percentage
```

### Surge Calculation

| Demand/Supply Ratio | Surge Multiplier |
|---------------------|------------------|
| < 0.5               | 1.0x             |
| 0.5 - 1.0           | 1.0x - 1.5x      |
| 1.0 - 2.0           | 1.5x - 2.0x      |
| > 2.0               | 2.0x - 3.0x (cap)|

## Concurrency Handling

1. **Optimistic Locking**: Version numbers on cabs and requests
2. **Distributed Locks**: Redis SETNX for request/cab locks during assignment
3. **Atomic Transactions**: Database transactions for pool creation
4. **Idempotent Operations**: Safe retry on conflicts

## Setup & Installation

### Prerequisites

- Node.js 18+
- Docker & Docker Compose
- npm or yarn

### Quick Start
```bash
# Clone repository
git clone <repository-url>
cd airport-ride-pooling

# Install dependencies
npm install

# Start databases
docker-compose up -d postgres redis

# Run migrations
npm run migrate

# Seed sample data
npm run seed

# Start server
npm run dev
```

### Environment Variables

Create `.env` file:
```env
NODE_ENV=development
PORT=3000

DATABASE_URL=postgresql://postgres:postgres@localhost:5432/ride_pooling
DB_HOST=localhost
DB_PORT=5432
DB_NAME=ride_pooling
DB_USER=postgres
DB_PASSWORD=postgres

REDIS_URL=redis://localhost:6379

MATCHING_INTERVAL_MS=30000
MAX_DETOUR_TOLERANCE=0.3
MAX_PASSENGERS_PER_CAB=4
MAX_LUGGAGE_PER_CAB=6
SEARCH_RADIUS_KM=5

BASE_FARE=50
RATE_PER_KM=12
POOL_DISCOUNT_PER_PASSENGER=0.10
MAX_SURGE_MULTIPLIER=3.0
```

## API Documentation

Swagger UI available at: `http://localhost:3000/api-docs`

### Endpoints Summary

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/passengers | Create passenger |
| GET | /api/passengers/:id | Get passenger |
| POST | /api/cabs | Register cab |
| GET | /api/cabs/available | Get available cabs |
| GET | /api/cabs/nearby | Find nearby cabs |
| PATCH | /api/cabs/:id/location | Update cab location |
| PATCH | /api/cabs/:id/status | Update cab status |
| POST | /api/ride-requests | Create ride request |
| GET | /api/ride-requests/:id | Get request with pool info |
| GET | /api/ride-requests/pending | Get pending requests |
| POST | /api/ride-requests/:id/cancel | Cancel request |
| GET | /api/pools/:id | Get pool details |
| PATCH | /api/pools/:id/status | Update pool status |
| POST | /api/pools/trigger-matching | Manual matching trigger |
| GET | /api/pools/status | Get matching engine status |
| POST | /api/pricing/estimate | Get price estimate |
| GET | /api/pricing/surge | Get current surge |
| POST | /api/pricing/breakdown | Get fare breakdown |

## Testing
```bash
# Run API tests (requires server running)
npm run test

# Run matching algorithm tests
npm run test:matching

# Run pricing tests
npm run test:pricing

# Run all unit tests
npm run test:all
```

## Sample API Usage

### 1. Create a Passenger
```bash
curl -X POST http://localhost:3000/api/passengers \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "phone": "9876543210",
    "email": "john@example.com"
  }'
```

### 2. Register a Cab
```bash
curl -X POST http://localhost:3000/api/cabs \
  -H "Content-Type: application/json" \
  -d '{
    "driverName": "Raj Kumar",
    "driverPhone": "9876543211",
    "licensePlate": "MH12AB1234",
    "currentLat": 19.0896,
    "currentLng": 72.8656,
    "totalSeats": 4,
    "luggageCapacity": 6
  }'
```

### 3. Create a Ride Request
```bash
curl -X POST http://localhost:3000/api/ride-requests \
  -H "Content-Type: application/json" \
  -d '{
    "passengerId": "<passenger-id>",
    "pickupLat": 19.0896,
    "pickupLng": 72.8656,
    "pickupAddress": "Mumbai Airport T2",
    "dropoffLat": 19.0760,
    "dropoffLng": 72.8777,
    "dropoffAddress": "Bandra Kurla Complex",
    "passengerCount": 1,
    "luggageCount": 2,
    "maxDetourTolerance": 0.3
  }'
```

### 4. Get Price Estimate
```bash
curl -X POST http://localhost:3000/api/pricing/estimate \
  -H "Content-Type: application/json" \
  -d '{
    "pickupLat": 19.0896,
    "pickupLng": 72.8656,
    "dropoffLat": 19.0760,
    "dropoffLng": 72.8777
  }'
```

### 5. Trigger Matching
```bash
curl -X POST http://localhost:3000/api/pools/trigger-matching
```

### 6. Check Request Status
```bash
curl http://localhost:3000/api/ride-requests/<request-id>
```

### 7. Cancel Request
```bash
curl -X POST http://localhost:3000/api/ride-requests/<request-id>/cancel \
  -H "Content-Type: application/json" \
  -d '{"reason": "Change of plans"}'
```

## Project Structure
```
airport-ride-pooling/
├── src/
│   ├── config/
│   │   ├── index.ts          # Configuration
│   │   ├── database.ts       # PostgreSQL connection
│   │   └── redis.ts          # Redis connection
│   ├── controllers/
│   │   ├── passenger.controller.ts
│   │   ├── cab.controller.ts
│   │   ├── rideRequest.controller.ts
│   │   ├── pool.controller.ts
│   │   └── pricing.controller.ts
│   ├── services/
│   │   ├── geo.service.ts    # Geospatial utilities
│   │   ├── redis.service.ts  # Caching & locks
│   │   ├── pricing.service.ts
│   │   └── matching/
│   │       ├── shareability.service.ts
│   │       ├── pool.service.ts
│   │       ├── assignment.service.ts
│   │       └── matching.service.ts
│   ├── models/
│   │   ├── passenger.model.ts
│   │   ├── cab.model.ts
│   │   ├── rideRequest.model.ts
│   │   └── poolGroup.model.ts
│   ├── routes/
│   ├── middlewares/
│   ├── types/
│   │   └── index.ts          # TypeScript interfaces
│   └── index.ts              # Entry point
├── migrations/
│   └── 1_create_tables.sql
├── tests/
│   ├── api.test.ts
│   ├── matching.test.ts
│   └── pricing.test.ts
├── docker-compose.yml
├── swagger.yaml
├── package.json
├── tsconfig.json
└── README.md
```

## Performance Considerations

1. **Batch Processing**: Requests collected in 30-second windows
2. **Spatial Indexing**: PostGIS GIST indexes for O(log n) queries
3. **Connection Pooling**: PostgreSQL pool with 20 connections
4. **Rate Limiting**: 100 requests/second per client
5. **Caching**: Redis for frequently accessed data
6. **Async Processing**: Non-blocking matching engine

## Assumptions

1. All rides are either from or to the airport
2. Maximum 4 passengers per standard cab
3. Maximum 30% detour tolerance by default
4. Matching runs every 30 seconds
5. Prices in INR (Indian Rupees)
6. Mumbai airport coordinates as reference point

## Future Improvements

1. Real-time WebSocket notifications
2. Machine learning for demand prediction
3. Multi-airport support
4. Driver mobile app integration
5. Payment gateway integration
6. Advanced routing with traffic data
7. Kubernetes deployment configuration