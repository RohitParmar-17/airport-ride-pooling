import { RideRequest, ShareabilityEdge } from '../../types';
import { GeoService } from '../geo.service';
import { config } from '../../config';

export const ShareabilityService = {
  buildShareabilityGraph(requests: RideRequest[]): ShareabilityEdge[] {
    const edges: ShareabilityEdge[] = [];
    const maxDetour = config.matching.maxDetourTolerance;

    for (let i = 0; i < requests.length; i++) {
      for (let j = i + 1; j < requests.length; j++) {
        const req1 = requests[i];
        const req2 = requests[j];

        if (!this.canShare(req1, req2)) continue;

        const result = this.calculateSharedRoute(req1, req2, maxDetour);
        if (result) {
          edges.push({
            request1: req1,
            request2: req2,
            combinedDistanceKm: result.distance,
            savings: result.savings,
          });
        }
      }
    }

    return edges.sort((a, b) => b.savings - a.savings);
  },

  canShare(req1: RideRequest, req2: RideRequest): boolean {
    const totalPassengers = req1.passengerCount + req2.passengerCount;
    const totalLuggage = req1.luggageCount + req2.luggageCount;

    if (totalPassengers > config.matching.maxPassengersPerCab) return false;
    if (totalLuggage > config.matching.maxLuggagePerCab) return false;

    const pickupDistance = GeoService.calculateDistance(
      req1.pickupLat, req1.pickupLng,
      req2.pickupLat, req2.pickupLng
    );

    if (pickupDistance > config.matching.searchRadiusKm) return false;

    return true;
  },

  calculateSharedRoute(req1: RideRequest, req2: RideRequest, maxDetour: number): { distance: number; savings: number } | null {
    const pickup1 = { lat: req1.pickupLat, lng: req1.pickupLng };
    const dropoff1 = { lat: req1.dropoffLat, lng: req1.dropoffLng };
    const pickup2 = { lat: req2.pickupLat, lng: req2.pickupLng };
    const dropoff2 = { lat: req2.dropoffLat, lng: req2.dropoffLng };

    const direct1 = req1.directDistanceKm;
    const direct2 = req2.directDistanceKm;
    const totalDirect = direct1 + direct2;

    const routeOptions = [
      { route: [pickup1, pickup2, dropoff1, dropoff2], p1Segments: [0, 2], p2Segments: [1, 3] },
      { route: [pickup1, pickup2, dropoff2, dropoff1], p1Segments: [0, 3], p2Segments: [1, 2] },
      { route: [pickup2, pickup1, dropoff1, dropoff2], p1Segments: [1, 2], p2Segments: [0, 3] },
      { route: [pickup2, pickup1, dropoff2, dropoff1], p1Segments: [1, 3], p2Segments: [0, 2] },
    ];

    let bestRoute = null;
    let bestDistance = Infinity;

    for (const option of routeOptions) {
      const distances: number[] = [];
      for (let i = 0; i < option.route.length - 1; i++) {
        distances.push(GeoService.calculateDistance(
          option.route[i].lat, option.route[i].lng,
          option.route[i + 1].lat, option.route[i + 1].lng
        ));
      }

      const totalDistance = distances.reduce((a, b) => a + b, 0);

      let actual1 = 0;
      for (let i = option.p1Segments[0]; i < option.p1Segments[1]; i++) {
        actual1 += distances[i];
      }

      let actual2 = 0;
      for (let i = option.p2Segments[0]; i < option.p2Segments[1]; i++) {
        actual2 += distances[i];
      }

      const detour1 = GeoService.calculateDetourPercentage(direct1, actual1);
      const detour2 = GeoService.calculateDetourPercentage(direct2, actual2);

      const tolerance1 = Math.min(req1.maxDetourTolerance, maxDetour);
      const tolerance2 = Math.min(req2.maxDetourTolerance, maxDetour);

      if (detour1 <= tolerance1 && detour2 <= tolerance2 && totalDistance < bestDistance) {
        bestDistance = totalDistance;
        bestRoute = option;
      }
    }

    if (bestRoute) {
      return {
        distance: bestDistance,
        savings: totalDirect - bestDistance,
      };
    }

    return null;
  },

  findCliques(edges: ShareabilityEdge[], maxSize: number): RideRequest[][] {
    const cliques: RideRequest[][] = [];
    const requestMap = new Map<string, Set<string>>();

    for (const edge of edges) {
      if (!requestMap.has(edge.request1.id)) {
        requestMap.set(edge.request1.id, new Set());
      }
      if (!requestMap.has(edge.request2.id)) {
        requestMap.set(edge.request2.id, new Set());
      }
      requestMap.get(edge.request1.id)!.add(edge.request2.id);
      requestMap.get(edge.request2.id)!.add(edge.request1.id);
    }

    const requestById = new Map<string, RideRequest>();
    for (const edge of edges) {
      requestById.set(edge.request1.id, edge.request1);
      requestById.set(edge.request2.id, edge.request2);
    }

    for (const edge of edges) {
      const clique: RideRequest[] = [edge.request1, edge.request2];
      cliques.push([...clique]);

      if (maxSize > 2) {
        const neighbors1 = requestMap.get(edge.request1.id)!;
        const neighbors2 = requestMap.get(edge.request2.id)!;
        const commonNeighbors = [...neighbors1].filter(id => neighbors2.has(id));

        for (const neighborId of commonNeighbors) {
          if (clique.length >= maxSize) break;

          const neighbor = requestById.get(neighborId)!;
          const canAdd = this.canAddToClique(clique, neighbor);

          if (canAdd) {
            clique.push(neighbor);
            cliques.push([...clique]);
          }
        }
      }
    }

    return cliques;
  },

  canAddToClique(clique: RideRequest[], newRequest: RideRequest): boolean {
    const totalPassengers = clique.reduce((sum, r) => sum + r.passengerCount, 0) + newRequest.passengerCount;
    const totalLuggage = clique.reduce((sum, r) => sum + r.luggageCount, 0) + newRequest.luggageCount;

    if (totalPassengers > config.matching.maxPassengersPerCab) return false;
    if (totalLuggage > config.matching.maxLuggagePerCab) return false;

    for (const req of clique) {
      if (!this.canShare(req, newRequest)) return false;
    }

    return true;
  },
};