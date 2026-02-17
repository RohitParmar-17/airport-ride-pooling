import { query, getClient } from '../config/database';
import { RideRequest, CreateRideRequestDTO, RequestStatus } from '../types';
import { GeoService } from '../services/geo.service';

export const RideRequestModel = {
  async create(data: CreateRideRequestDTO): Promise<RideRequest> {
    const directDistance = GeoService.calculateDistance(
      data.pickupLat, data.pickupLng,
      data.dropoffLat, data.dropoffLng
    );
    const result = await query(
      `INSERT INTO ride_requests (passenger_id, pickup_lat, pickup_lng, pickup_address, dropoff_lat, dropoff_lng, dropoff_address, passenger_count, luggage_count, max_detour_tolerance, direct_distance_km)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [data.passengerId, data.pickupLat, data.pickupLng, data.pickupAddress, data.dropoffLat, data.dropoffLng, data.dropoffAddress, data.passengerCount || 1, data.luggageCount || 1, data.maxDetourTolerance || 0.3, directDistance]
    );
    return this.mapRow(result.rows[0]);
  },

  async findById(id: string): Promise<RideRequest | null> {
    const result = await query('SELECT * FROM ride_requests WHERE id = $1', [id]);
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async findPending(): Promise<RideRequest[]> {
    const result = await query(
      `SELECT * FROM ride_requests WHERE status = 'pending' ORDER BY created_at ASC`
    );
    return result.rows.map(this.mapRow);
  },

  async findByPassenger(passengerId: string): Promise<RideRequest[]> {
    const result = await query(
      'SELECT * FROM ride_requests WHERE passenger_id = $1 ORDER BY created_at DESC',
      [passengerId]
    );
    return result.rows.map(this.mapRow);
  },

  async updateStatus(id: string, status: RequestStatus, version: number): Promise<RideRequest | null> {
    const timestampField = status === 'matched' ? 'matched_at' : status === 'completed' ? 'completed_at' : status === 'cancelled' ? 'cancelled_at' : null;
    let queryText = `UPDATE ride_requests SET status = $2, version = version + 1`;
    if (timestampField) {
      queryText += `, ${timestampField} = CURRENT_TIMESTAMP`;
    }
    queryText += ` WHERE id = $1 AND version = $3 RETURNING *`;
    const result = await query(queryText, [id, status, version]);
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async findNearbyPending(lat: number, lng: number, radiusKm: number): Promise<RideRequest[]> {
    const result = await query(
      `SELECT *, ST_Distance(pickup_location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) / 1000 as distance_km
       FROM ride_requests 
       WHERE status = 'pending'
       AND ST_DWithin(pickup_location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $3 * 1000)
       ORDER BY created_at ASC`,
      [lat, lng, radiusKm]
    );
    return result.rows.map(this.mapRow);
  },

  async countByStatus(status: RequestStatus): Promise<number> {
    const result = await query(
      'SELECT COUNT(*) as count FROM ride_requests WHERE status = $1',
      [status]
    );
    return parseInt(result.rows[0].count);
  },

  async findAll(limit = 50, offset = 0): Promise<RideRequest[]> {
    const result = await query(
      'SELECT * FROM ride_requests ORDER BY created_at DESC LIMIT $1 OFFSET $2',
      [limit, offset]
    );
    return result.rows.map(this.mapRow);
  },

  mapRow(row: any): RideRequest {
    return {
      id: row.id,
      passengerId: row.passenger_id,
      pickupLat: parseFloat(row.pickup_lat),
      pickupLng: parseFloat(row.pickup_lng),
      pickupAddress: row.pickup_address,
      dropoffLat: parseFloat(row.dropoff_lat),
      dropoffLng: parseFloat(row.dropoff_lng),
      dropoffAddress: row.dropoff_address,
      passengerCount: row.passenger_count,
      luggageCount: row.luggage_count,
      maxDetourTolerance: parseFloat(row.max_detour_tolerance),
      directDistanceKm: parseFloat(row.direct_distance_km),
      status: row.status,
      createdAt: row.created_at,
      matchedAt: row.matched_at,
      completedAt: row.completed_at,
      cancelledAt: row.cancelled_at,
      version: row.version,
    };
  },
};