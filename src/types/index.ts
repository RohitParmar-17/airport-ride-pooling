export interface Coordinates {
  lat: number;
  lng: number;
}

export interface Passenger {
  id: string;
  name: string;
  phone: string;
  email?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Cab {
  id: string;
  driverName: string;
  driverPhone: string;
  licensePlate: string;
  currentLat: number;
  currentLng: number;
  totalSeats: number;
  availableSeats: number;
  luggageCapacity: number;
  availableLuggageSpace: number;
  status: CabStatus;
  geohash: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface RideRequest {
  id: string;
  passengerId: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress?: string;
  dropoffLat: number;
  dropoffLng: number;
  dropoffAddress?: string;
  passengerCount: number;
  luggageCount: number;
  maxDetourTolerance: number;
  directDistanceKm: number;
  status: RequestStatus;
  createdAt: Date;
  matchedAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  version: number;
}

export interface PoolGroup {
  id: string;
  cabId: string;
  totalPassengers: number;
  totalLuggage: number;
  totalDistanceKm: number;
  optimizedRoute: RouteStop[];
  status: PoolStatus;
  createdAt: Date;
  confirmedAt?: Date;
  completedAt?: Date;
  version: number;
}

export interface PoolMember {
  id: string;
  poolGroupId: string;
  rideRequestId: string;
  pickupOrder: number;
  dropoffOrder: number;
  estimatedPickupTime?: Date;
  estimatedDropoffTime?: Date;
  actualDistanceKm: number;
  detourPercentage: number;
  basePrice: number;
  surgeMultiplier: number;
  poolDiscount: number;
  finalPrice: number;
  createdAt: Date;
}

export interface RouteStop {
  type: 'pickup' | 'dropoff';
  requestId: string;
  lat: number;
  lng: number;
  order: number;
  estimatedTime?: Date;
}

export interface PricingLog {
  id: string;
  rideRequestId: string;
  poolGroupId?: string;
  basePrice: number;
  distanceKm: number;
  surgeMultiplier: number;
  poolDiscount: number;
  detourCompensation: number;
  finalPrice: number;
  demandCount: number;
  supplyCount: number;
  calculatedAt: Date;
}

export interface Cancellation {
  id: string;
  rideRequestId: string;
  poolGroupId?: string;
  reason?: string;
  cancelledBy: 'passenger' | 'driver' | 'system';
  refundAmount: number;
  createdAt: Date;
}

export type RequestStatus = 'pending' | 'matched' | 'in_progress' | 'completed' | 'cancelled';
export type CabStatus = 'available' | 'en_route' | 'busy' | 'offline';
export type PoolStatus = 'forming' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';

export interface CreateRideRequestDTO {
  passengerId: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress?: string;
  dropoffLat: number;
  dropoffLng: number;
  dropoffAddress?: string;
  passengerCount?: number;
  luggageCount?: number;
  maxDetourTolerance?: number;
}

export interface CreatePassengerDTO {
  name: string;
  phone: string;
  email?: string;
}

export interface CreateCabDTO {
  driverName: string;
  driverPhone: string;
  licensePlate: string;
  currentLat: number;
  currentLng: number;
  totalSeats?: number;
  luggageCapacity?: number;
}

export interface UpdateCabLocationDTO {
  currentLat: number;
  currentLng: number;
}

export interface PriceEstimateDTO {
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  passengerCount?: number;
}

export interface ShareabilityEdge {
  request1: RideRequest;
  request2: RideRequest;
  combinedDistanceKm: number;
  savings: number;
}

export interface FeasiblePool {
  requests: RideRequest[];
  totalPassengers: number;
  totalLuggage: number;
  optimizedRoute: RouteStop[];
  totalDistanceKm: number;
  maxDetour: number;
}

export interface CabAssignment {
  cab: Cab;
  pool: FeasiblePool;
  score: number;
}

export interface MatchingResult {
  assignments: CabAssignment[];
  unmatchedRequests: RideRequest[];
  timestamp: Date;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  total: number;
  page: number;
  limit: number;
}