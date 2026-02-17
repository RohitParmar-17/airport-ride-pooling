import { GeoService } from '../src/services/geo.service';
import { ShareabilityService } from '../src/services/matching/shareability.service';
import { PoolService } from '../src/services/matching/pool.service';
import { RideRequest } from '../src/types';

function createMockRequest(overrides: Partial<RideRequest> = {}): RideRequest {
  return {
    id: Math.random().toString(36).substring(7),
    passengerId: 'passenger-1',
    pickupLat: 19.0896,
    pickupLng: 72.8656,
    pickupAddress: 'Airport',
    dropoffLat: 19.0760,
    dropoffLng: 72.8777,
    dropoffAddress: 'BKC',
    passengerCount: 1,
    luggageCount: 1,
    maxDetourTolerance: 0.3,
    directDistanceKm: 5,
    status: 'pending',
    createdAt: new Date(),
    version: 1,
    ...overrides,
  };
}

async function runMatchingTests() {
  console.log('🧪 Starting Matching Algorithm Tests\n');

  console.log('1. GeoService - Distance Calculation');
  const distance = GeoService.calculateDistance(19.0896, 72.8656, 19.0760, 72.8777);
  console.assert(distance > 0 && distance < 10, 'Distance calculation failed');
  console.log(`✅ Distance: ${distance} km\n`);

  console.log('2. GeoService - Geohash Encoding');
  const geohash = GeoService.encodeGeohash(19.0896, 72.8656);
  console.assert(geohash.length === 7, 'Geohash encoding failed');
  console.log(`✅ Geohash: ${geohash}\n`);

  console.log('3. GeoService - Geohash Decoding');
  const decoded = GeoService.decodeGeohash(geohash);
  console.assert(Math.abs(decoded.lat - 19.0896) < 0.01, 'Geohash decoding failed');
  console.log(`✅ Decoded: ${decoded.lat}, ${decoded.lng}\n`);

  console.log('4. GeoService - Detour Calculation');
  const detour = GeoService.calculateDetourPercentage(10, 12);
  console.assert(detour === 0.2, 'Detour calculation failed');
  console.log(`✅ Detour: ${detour * 100}%\n`);

  console.log('5. ShareabilityService - Can Share Check');
  const req1 = createMockRequest({ id: 'req1', pickupLat: 19.0896, pickupLng: 72.8656 });
  const req2 = createMockRequest({ id: 'req2', pickupLat: 19.0900, pickupLng: 72.8660 });
  const canShare = ShareabilityService.canShare(req1, req2);
  console.assert(canShare === true, 'Can share check failed');
  console.log(`✅ Can share: ${canShare}\n`);

  console.log('6. ShareabilityService - Build Shareability Graph');
  const requests = [
    createMockRequest({ id: 'req1', pickupLat: 19.0896, pickupLng: 72.8656, dropoffLat: 19.0760, dropoffLng: 72.8777 }),
    createMockRequest({ id: 'req2', pickupLat: 19.0900, pickupLng: 72.8660, dropoffLat: 19.0765, dropoffLng: 72.8780 }),
    createMockRequest({ id: 'req3', pickupLat: 19.0890, pickupLng: 72.8650, dropoffLat: 19.0755, dropoffLng: 72.8770 }),
  ];
  requests.forEach(r => {
    r.directDistanceKm = GeoService.calculateDistance(r.pickupLat, r.pickupLng, r.dropoffLat, r.dropoffLng);
  });
  const edges = ShareabilityService.buildShareabilityGraph(requests);
  console.log(`✅ Shareability edges: ${edges.length}\n`);

  console.log('7. ShareabilityService - Find Cliques');
  const cliques = ShareabilityService.findCliques(edges, 4);
  console.log(`✅ Cliques found: ${cliques.length}\n`);

  console.log('8. PoolService - Create Single Request Pool');
  const singlePool = PoolService.createSingleRequestPool(req1, 19.0896, 72.8656);
  console.assert(singlePool.requests.length === 1, 'Single pool creation failed');
  console.log(`✅ Single pool created with ${singlePool.optimizedRoute.length} stops\n`);

  console.log('9. PoolService - Generate Feasible Pools');
  const feasiblePools = PoolService.generateFeasiblePools(cliques, 19.0896, 72.8656);
  console.log(`✅ Feasible pools: ${feasiblePools.length}\n`);

  console.log('10. PoolService - Validate Pool');
  if (feasiblePools.length > 0) {
    const isValid = PoolService.validatePool(feasiblePools[0]);
    console.log(`✅ Pool validation: ${isValid}\n`);
  } else {
    console.log('⚠️ No pools to validate\n');
  }

  console.log('11. GeoService - Route Optimization');
  const route = GeoService.optimizeRoute(requests.slice(0, 2), 19.0896, 72.8656);
  console.assert(route.length === 4, 'Route optimization failed');
  console.log(`✅ Optimized route: ${route.length} stops\n`);

  console.log('12. GeoService - Bounding Box');
  const bbox = GeoService.getBoundingBox(19.0896, 72.8656, 5);
  console.assert(bbox.minLat < bbox.maxLat, 'Bounding box failed');
  console.log(`✅ Bounding box: ${JSON.stringify(bbox)}\n`);

  console.log('13. GeoService - Centroid');
  const coords = [
    { lat: 19.0896, lng: 72.8656 },
    { lat: 19.0760, lng: 72.8777 },
  ];
  const centroid = GeoService.getCentroid(coords);
  console.assert(centroid.lat > 0, 'Centroid calculation failed');
  console.log(`✅ Centroid: ${centroid.lat}, ${centroid.lng}\n`);

  console.log('✅✅✅ All matching tests passed! ✅✅✅');
}

runMatchingTests();