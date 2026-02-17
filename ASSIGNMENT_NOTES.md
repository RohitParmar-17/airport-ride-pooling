# Assignment Implementation Notes

## Deliverables Checklist

### 1. DSA Approach with Complexity Analysis ✅

**Algorithm**: Simplified Alonso-Mora approach for ride-pooling

**Complexity**:
- Shareability Graph Construction: O(R²) - comparing all request pairs
- Clique Finding: O(E × k) - where E = edges, k = max clique size
- Pool Generation: O(C × k!) - for each clique, generate route permutations
- Assignment: O(P × V) - matching pools to vehicles
- Overall: O(R² + P × V) per matching cycle

**Data Structures**:
- Geohash for spatial partitioning
- Adjacency list for shareability graph
- Priority queue (implicit via sorting) for assignment

### 2. Low Level Design ✅

**Class Diagram** (conceptual):
```
PassengerModel ──────┐
                     │
CabModel ────────────┼──▶ MatchingService
                     │         │
RideRequestModel ────┘         ▼
                          PoolGroupModel
                               │
                               ▼
                         PoolMemberModel
```

**Design Patterns Used**:
- Repository Pattern: Models abstract database operations
- Service Layer: Business logic separated from controllers
- Singleton: Matching engine runs as single instance
- Strategy: Pricing calculations use interchangeable formulas

### 3. High Level Architecture ✅

See README.md architecture diagram.

Key components:
- API Gateway with rate limiting
- Microservice-ready structure (can be split)
- Event-driven matching engine
- Distributed caching layer

### 4. Concurrency Handling Strategy ✅

**Implemented**:
- Optimistic locking with version numbers
- Redis distributed locks (SETNX)
- Database transactions for atomicity
- Lock ordering to prevent deadlocks

**Code Location**: 
- `src/services/redis.service.ts` - Lock primitives
- `src/services/matching/matching.service.ts` - Lock usage

### 5. Database Schema and Indexing Strategy ✅

**Tables**: 6 main tables with proper foreign keys

**Indexes**:
- GIST spatial indexes on geography columns
- Partial indexes for status-based queries
- Composite indexes for common query patterns

**Code Location**: `migrations/1_create_tables.sql`

### 6. Dynamic Pricing Formula ✅
```
Final = (BaseFare + Distance × Rate) × Surge × (1 - PoolDiscount) - DetourCompensation
```

**Code Location**: `src/services/pricing.service.ts`

## Performance Targets

| Metric | Target | Implementation |
|--------|--------|----------------|
| Concurrent Users | 10,000 | Connection pooling, Redis caching |
| Requests/Second | 100 | Rate limiting, async processing |
| Latency | <300ms | Spatial indexes, batch processing |

## API Endpoints Implemented

- Passenger CRUD
- Cab management with location updates
- Ride request lifecycle
- Pool management
- Pricing estimation
- Manual matching trigger

## Testing

- API integration tests
- Matching algorithm unit tests
- Pricing calculation tests

## How to Run
```bash
docker-compose up -d postgres redis
npm install
npm run migrate
npm run seed
npm run dev
```

Access:
- API: http://localhost:3000/api
- Docs: http://localhost:3000/api-docs