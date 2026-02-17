import { RideRequest, FeasiblePool, RouteStop } from '../../types';
import { GeoService } from '../geo.service';
import { config } from '../../config';

export const PoolService = {
  generateFeasiblePools(cliques: RideRequest[][], cabLat: number, cabLng: number): FeasiblePool[] {
    const pools: FeasiblePool[] = [];

    for (const clique of cliques) {
      const pool = this.createPool(clique, cabLat, cabLng);
      if (pool && this.validatePool(pool)) {
        pools.push(pool);
      }
    }

    pools.sort((a, b) => {
      const scoreA = this.calculatePoolScore(a);
      const scoreB = this.calculatePoolScore(b);
      return scoreB - scoreA;
    });

    return pools;
  },

  createPool(requests: RideRequest[], cabLat: number, cabLng: number): FeasiblePool | null {
    const totalPassengers = requests.reduce((sum, r) => sum + r.passengerCount, 0);
    const totalLuggage = requests.reduce((sum, r) => sum + r.luggageCount, 0);

    if (totalPassengers > config.matching.maxPassengersPerCab) return null;
    if (totalLuggage > config.matching.maxLuggagePerCab) return null;

    const optimizedRoute = GeoService.optimizeRoute(requests, cabLat, cabLng);
    const totalDistanceKm = this.calculateTotalRouteDistance(optimizedRoute, cabLat, cabLng);

    let maxDetour = 0;
    for (const request of requests) {
      const actualDistance = GeoService.calculateIndividualDistance(request, optimizedRoute);
      const detour = GeoService.calculateDetourPercentage(request.directDistanceKm, actualDistance);
      
      if (detour > request.maxDetourTolerance) {
        return null;
      }
      maxDetour = Math.max(maxDetour, detour);
    }

    return {
      requests,
      totalPassengers,
      totalLuggage,
      optimizedRoute,
      totalDistanceKm,
      maxDetour,
    };
  },

  calculateTotalRouteDistance(route: RouteStop[], startLat: number, startLng: number): number {
    if (route.length === 0) return 0;

    let distance = GeoService.calculateDistance(startLat, startLng, route[0].lat, route[0].lng);

    for (let i = 0; i < route.length - 1; i++) {
      distance += GeoService.calculateDistance(
        route[i].lat, route[i].lng,
        route[i + 1].lat, route[i + 1].lng
      );
    }

    return Math.round(distance * 100) / 100;
  },

  validatePool(pool: FeasiblePool): boolean {
    if (pool.totalPassengers > config.matching.maxPassengersPerCab) return false;
    if (pool.totalLuggage > config.matching.maxLuggagePerCab) return false;
    if (pool.maxDetour > config.matching.maxDetourTolerance) return false;

    const pickupCounts = new Map<string, number>();
    const dropoffCounts = new Map<string, number>();

    for (const stop of pool.optimizedRoute) {
      if (stop.type === 'pickup') {
        pickupCounts.set(stop.requestId, (pickupCounts.get(stop.requestId) || 0) + 1);
      } else {
        dropoffCounts.set(stop.requestId, (dropoffCounts.get(stop.requestId) || 0) + 1);
      }
    }

    for (const request of pool.requests) {
      if (pickupCounts.get(request.id) !== 1 || dropoffCounts.get(request.id) !== 1) {
        return false;
      }
    }

    for (const request of pool.requests) {
      const pickupIdx = pool.optimizedRoute.findIndex(s => s.requestId === request.id && s.type === 'pickup');
      const dropoffIdx = pool.optimizedRoute.findIndex(s => s.requestId === request.id && s.type === 'dropoff');
      if (pickupIdx >= dropoffIdx) return false;
    }

    return true;
  },

  calculatePoolScore(pool: FeasiblePool): number {
    const passengerScore = pool.totalPassengers * 10;
    const directSum = pool.requests.reduce((sum, r) => sum + r.directDistanceKm, 0);
    const savingsScore = (directSum - pool.totalDistanceKm) * 5;
    const detourPenalty = pool.maxDetour * 20;

    return passengerScore + savingsScore - detourPenalty;
  },

  createSingleRequestPool(request: RideRequest, cabLat: number, cabLng: number): FeasiblePool {
    const route: RouteStop[] = [
      { type: 'pickup', requestId: request.id, lat: request.pickupLat, lng: request.pickupLng, order: 1 },
      { type: 'dropoff', requestId: request.id, lat: request.dropoffLat, lng: request.dropoffLng, order: 2 },
    ];

    const distanceToCab = GeoService.calculateDistance(cabLat, cabLng, request.pickupLat, request.pickupLng);
    const totalDistance = distanceToCab + request.directDistanceKm;

    return {
      requests: [request],
      totalPassengers: request.passengerCount,
      totalLuggage: request.luggageCount,
      optimizedRoute: route,
      totalDistanceKm: totalDistance,
      maxDetour: 0,
    };
  },
};