import { Cab, RideRequest, FeasiblePool, CabAssignment, MatchingResult } from '../../types';
import { GeoService } from '../geo.service';
import { ShareabilityService } from './shareability.service';
import { PoolService } from './pool.service';
import { config } from '../../config';

export const AssignmentService = {
  assignPoolsToCabs(pools: FeasiblePool[], cabs: Cab[]): CabAssignment[] {
    const assignments: CabAssignment[] = [];
    const assignedCabs = new Set<string>();
    const assignedRequests = new Set<string>();

    const scoredAssignments: { cab: Cab; pool: FeasiblePool; score: number }[] = [];

    for (const pool of pools) {
      for (const cab of cabs) {
        if (assignedCabs.has(cab.id)) continue;
        if (cab.availableSeats < pool.totalPassengers) continue;
        if (cab.availableLuggageSpace < pool.totalLuggage) continue;

        const score = this.calculateAssignmentScore(cab, pool);
        scoredAssignments.push({ cab, pool, score });
      }
    }

    scoredAssignments.sort((a, b) => b.score - a.score);

    for (const { cab, pool, score } of scoredAssignments) {
      if (assignedCabs.has(cab.id)) continue;

      const hasAssignedRequest = pool.requests.some(r => assignedRequests.has(r.id));
      if (hasAssignedRequest) continue;

      assignments.push({ cab, pool, score });
      assignedCabs.add(cab.id);
      pool.requests.forEach(r => assignedRequests.add(r.id));
    }

    return assignments;
  },

  calculateAssignmentScore(cab: Cab, pool: FeasiblePool): number {
    const poolCentroid = GeoService.getCentroid(
      pool.requests.map(r => ({ lat: r.pickupLat, lng: r.pickupLng }))
    );

    const distanceToCentroid = GeoService.calculateDistance(
      cab.currentLat, cab.currentLng,
      poolCentroid.lat, poolCentroid.lng
    );

    const distanceScore = Math.max(0, 100 - distanceToCentroid * 10);
    const utilizationScore = (pool.totalPassengers / cab.totalSeats) * 50;
    const poolSizeScore = pool.requests.length * 20;
    const savingsScore = PoolService.calculatePoolScore(pool);

    return distanceScore + utilizationScore + poolSizeScore + savingsScore;
  },

  async runMatching(pendingRequests: RideRequest[], availableCabs: Cab[]): Promise<MatchingResult> {
    const timestamp = new Date();

    if (pendingRequests.length === 0 || availableCabs.length === 0) {
      return { assignments: [], unmatchedRequests: pendingRequests, timestamp };
    }

    const shareabilityEdges = ShareabilityService.buildShareabilityGraph(pendingRequests);
    const cliques = ShareabilityService.findCliques(shareabilityEdges, config.matching.maxPassengersPerCab);

    const allPools: FeasiblePool[] = [];

    for (const cab of availableCabs) {
      const feasiblePools = PoolService.generateFeasiblePools(cliques, cab.currentLat, cab.currentLng);
      allPools.push(...feasiblePools);
    }

    for (const request of pendingRequests) {
      const isInPool = allPools.some(pool => pool.requests.some(r => r.id === request.id));
      if (!isInPool && availableCabs.length > 0) {
        const nearestCab = this.findNearestCab(request, availableCabs);
        if (nearestCab) {
          const singlePool = PoolService.createSingleRequestPool(request, nearestCab.currentLat, nearestCab.currentLng);
          allPools.push(singlePool);
        }
      }
    }

    const assignments = this.assignPoolsToCabs(allPools, availableCabs);

    const matchedRequestIds = new Set<string>();
    for (const assignment of assignments) {
      assignment.pool.requests.forEach(r => matchedRequestIds.add(r.id));
    }

    const unmatchedRequests = pendingRequests.filter(r => !matchedRequestIds.has(r.id));

    return { assignments, unmatchedRequests, timestamp };
  },

  findNearestCab(request: RideRequest, cabs: Cab[]): Cab | null {
    let nearest: Cab | null = null;
    let minDistance = Infinity;

    for (const cab of cabs) {
      if (cab.availableSeats < request.passengerCount) continue;
      if (cab.availableLuggageSpace < request.luggageCount) continue;

      const distance = GeoService.calculateDistance(
        cab.currentLat, cab.currentLng,
        request.pickupLat, request.pickupLng
      );

      if (distance < minDistance) {
        minDistance = distance;
        nearest = cab;
      }
    }

    return nearest;
  },
};