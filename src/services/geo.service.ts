import { Coordinates, RouteStop, RideRequest } from '../types';

const EARTH_RADIUS_KM = 6371;

export const GeoService = {
  calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const dLat = this.toRadians(lat2 - lat1);
    const dLng = this.toRadians(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
  },

  toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  },

  encodeGeohash(lat: number, lng: number, precision: number = 7): string {
    const base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
    let minLat = -90, maxLat = 90;
    let minLng = -180, maxLng = 180;
    let hash = '';
    let isEven = true;
    let bit = 0;
    let ch = 0;

    while (hash.length < precision) {
      if (isEven) {
        const mid = (minLng + maxLng) / 2;
        if (lng >= mid) {
          ch |= (1 << (4 - bit));
          minLng = mid;
        } else {
          maxLng = mid;
        }
      } else {
        const mid = (minLat + maxLat) / 2;
        if (lat >= mid) {
          ch |= (1 << (4 - bit));
          minLat = mid;
        } else {
          maxLat = mid;
        }
      }
      isEven = !isEven;
      if (bit < 4) {
        bit++;
      } else {
        hash += base32[ch];
        bit = 0;
        ch = 0;
      }
    }
    return hash;
  },

  getGeohashNeighbors(geohash: string): string[] {
    const precision = geohash.length;
    const { lat, lng } = this.decodeGeohash(geohash);
    const latErr = 90 / Math.pow(2, Math.floor(precision * 2.5));
    const lngErr = 180 / Math.pow(2, Math.floor(precision * 2.5));
    
    const neighbors: string[] = [];
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        neighbors.push(this.encodeGeohash(lat + i * latErr * 2, lng + j * lngErr * 2, precision));
      }
    }
    return [...new Set(neighbors)];
  },

  decodeGeohash(geohash: string): Coordinates {
    const base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
    let minLat = -90, maxLat = 90;
    let minLng = -180, maxLng = 180;
    let isEven = true;

    for (const char of geohash) {
      const idx = base32.indexOf(char);
      for (let i = 4; i >= 0; i--) {
        const bit = (idx >> i) & 1;
        if (isEven) {
          const mid = (minLng + maxLng) / 2;
          if (bit === 1) {
            minLng = mid;
          } else {
            maxLng = mid;
          }
        } else {
          const mid = (minLat + maxLat) / 2;
          if (bit === 1) {
            minLat = mid;
          } else {
            maxLat = mid;
          }
        }
        isEven = !isEven;
      }
    }
    return {
      lat: (minLat + maxLat) / 2,
      lng: (minLng + maxLng) / 2,
    };
  },

  calculateRouteDistance(stops: Coordinates[]): number {
    let total = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      total += this.calculateDistance(
        stops[i].lat, stops[i].lng,
        stops[i + 1].lat, stops[i + 1].lng
      );
    }
    return Math.round(total * 100) / 100;
  },

  calculateDetourPercentage(directDistance: number, actualDistance: number): number {
    if (directDistance === 0) return 0;
    return Math.round(((actualDistance - directDistance) / directDistance) * 100) / 100;
  },

  isWithinDetourTolerance(directDistance: number, actualDistance: number, tolerance: number): boolean {
    const detour = this.calculateDetourPercentage(directDistance, actualDistance);
    return detour <= tolerance;
  },

  optimizeRoute(requests: RideRequest[], startLat: number, startLng: number): RouteStop[] {
    const stops: RouteStop[] = [];
    
    requests.forEach(req => {
      stops.push({
        type: 'pickup',
        requestId: req.id,
        lat: req.pickupLat,
        lng: req.pickupLng,
        order: 0,
      });
      stops.push({
        type: 'dropoff',
        requestId: req.id,
        lat: req.dropoffLat,
        lng: req.dropoffLng,
        order: 0,
      });
    });

    const optimized: RouteStop[] = [];
    const remaining = [...stops];
    let currentLat = startLat;
    let currentLng = startLng;
    const pickedUp = new Set<string>();

    while (remaining.length > 0) {
      const validStops = remaining.filter(stop => {
        if (stop.type === 'pickup') return true;
        return pickedUp.has(stop.requestId);
      });

      let nearest: RouteStop | null = null;
      let nearestDist = Infinity;

      for (const stop of validStops) {
        const dist = this.calculateDistance(currentLat, currentLng, stop.lat, stop.lng);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearest = stop;
        }
      }

      if (nearest) {
        nearest.order = optimized.length + 1;
        optimized.push(nearest);
        
        if (nearest.type === 'pickup') {
          pickedUp.add(nearest.requestId);
        }
        
        currentLat = nearest.lat;
        currentLng = nearest.lng;
        
        const idx = remaining.findIndex(s => s.requestId === nearest!.requestId && s.type === nearest!.type);
        remaining.splice(idx, 1);
      }
    }

    return optimized;
  },

  calculateIndividualDistance(request: RideRequest, route: RouteStop[]): number {
    const pickupIdx = route.findIndex(s => s.requestId === request.id && s.type === 'pickup');
    const dropoffIdx = route.findIndex(s => s.requestId === request.id && s.type === 'dropoff');
    
    if (pickupIdx === -1 || dropoffIdx === -1) return request.directDistanceKm;

    let distance = 0;
    for (let i = pickupIdx; i < dropoffIdx; i++) {
      distance += this.calculateDistance(
        route[i].lat, route[i].lng,
        route[i + 1].lat, route[i + 1].lng
      );
    }
    return Math.round(distance * 100) / 100;
  },

  areRequestsShareable(req1: RideRequest, req2: RideRequest, maxDetour: number): boolean {
    const pickup1 = { lat: req1.pickupLat, lng: req1.pickupLng };
    const dropoff1 = { lat: req1.dropoffLat, lng: req1.dropoffLng };
    const pickup2 = { lat: req2.pickupLat, lng: req2.pickupLng };
    const dropoff2 = { lat: req2.dropoffLat, lng: req2.dropoffLng };

    const direct1 = req1.directDistanceKm;
    const direct2 = req2.directDistanceKm;

    const routeOptions = [
      [pickup1, pickup2, dropoff1, dropoff2],
      [pickup1, pickup2, dropoff2, dropoff1],
      [pickup2, pickup1, dropoff1, dropoff2],
      [pickup2, pickup1, dropoff2, dropoff1],
    ];

    for (const route of routeOptions) {
      const totalDist = this.calculateRouteDistance(route);
      
      const p1PickupIdx = route.indexOf(pickup1);
      const p1DropoffIdx = route.indexOf(dropoff1);
      const p2PickupIdx = route.indexOf(pickup2);
      const p2DropoffIdx = route.indexOf(dropoff2);

      let actual1 = 0;
      for (let i = p1PickupIdx; i < p1DropoffIdx; i++) {
        actual1 += this.calculateDistance(route[i].lat, route[i].lng, route[i + 1].lat, route[i + 1].lng);
      }

      let actual2 = 0;
      for (let i = p2PickupIdx; i < p2DropoffIdx; i++) {
        actual2 += this.calculateDistance(route[i].lat, route[i].lng, route[i + 1].lat, route[i + 1].lng);
      }

      const detour1 = this.calculateDetourPercentage(direct1, actual1);
      const detour2 = this.calculateDetourPercentage(direct2, actual2);

      if (detour1 <= Math.min(req1.maxDetourTolerance, maxDetour) && 
          detour2 <= Math.min(req2.maxDetourTolerance, maxDetour)) {
        return true;
      }
    }

    return false;
  },

  getBoundingBox(lat: number, lng: number, radiusKm: number): { minLat: number; maxLat: number; minLng: number; maxLng: number } {
    const latDelta = radiusKm / 111;
    const lngDelta = radiusKm / (111 * Math.cos(this.toRadians(lat)));
    
    return {
      minLat: lat - latDelta,
      maxLat: lat + latDelta,
      minLng: lng - lngDelta,
      maxLng: lng + lngDelta,
    };
  },

  getCentroid(coordinates: Coordinates[]): Coordinates {
    if (coordinates.length === 0) return { lat: 0, lng: 0 };
    
    const sum = coordinates.reduce(
      (acc, coord) => ({ lat: acc.lat + coord.lat, lng: acc.lng + coord.lng }),
      { lat: 0, lng: 0 }
    );
    
    return {
      lat: sum.lat / coordinates.length,
      lng: sum.lng / coordinates.length,
    };
  },
};