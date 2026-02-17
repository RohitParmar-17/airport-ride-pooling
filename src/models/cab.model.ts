import { query, getClient } from '../config/database';
import { Cab, CreateCabDTO, UpdateCabLocationDTO, CabStatus } from '../types';
import { GeoService } from '../services/geo.service';

export const CabModel = {
  async create(data: CreateCabDTO): Promise<Cab> {
    const geohash = GeoService.encodeGeohash(data.currentLat, data.currentLng);
    const result = await query(
      `INSERT INTO cabs (driver_name, driver_phone, license_plate, current_lat, current_lng, total_seats, luggage_capacity, available_seats, available_luggage_space, geohash, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $6, $7, $8, 'available')
       RETURNING *`,
      [data.driverName, data.driverPhone, data.licensePlate, data.currentLat, data.currentLng, data.totalSeats || 4, data.luggageCapacity || 6, geohash]
    );
    return this.mapRow(result.rows[0]);
  },

  async findById(id: string): Promise<Cab | null> {
    const result = await query('SELECT * FROM cabs WHERE id = $1', [id]);
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async findAvailable(): Promise<Cab[]> {
    const result = await query(
      `SELECT * FROM cabs WHERE status = 'available' AND available_seats > 0`
    );
    return result.rows.map(this.mapRow);
  },

  async findNearby(lat: number, lng: number, radiusKm: number): Promise<Cab[]> {
    const result = await query(
      `SELECT *, ST_Distance(current_location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) / 1000 as distance_km
       FROM cabs 
       WHERE status = 'available' 
       AND available_seats > 0
       AND ST_DWithin(current_location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $3 * 1000)
       ORDER BY distance_km`,
      [lat, lng, radiusKm]
    );
    return result.rows.map(this.mapRow);
  },

  async updateLocation(id: string, data: UpdateCabLocationDTO): Promise<Cab | null> {
    const geohash = GeoService.encodeGeohash(data.currentLat, data.currentLng);
    const result = await query(
      `UPDATE cabs SET current_lat = $2, current_lng = $3, geohash = $4 WHERE id = $1 RETURNING *`,
      [id, data.currentLat, data.currentLng, geohash]
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async updateStatus(id: string, status: CabStatus): Promise<Cab | null> {
    const result = await query(
      `UPDATE cabs SET status = $2 WHERE id = $1 RETURNING *`,
      [id, status]
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async updateAvailability(id: string, seats: number, luggage: number, version: number): Promise<Cab | null> {
    const client = await getClient();
    try {
      const result = await client.query(
        `UPDATE cabs 
         SET available_seats = $2, available_luggage_space = $3, version = version + 1
         WHERE id = $1 AND version = $4
         RETURNING *`,
        [id, seats, luggage, version]
      );
      return result.rows[0] ? this.mapRow(result.rows[0]) : null;
    } finally {
      client.release();
    }
  },

  async findAll(limit = 50, offset = 0): Promise<Cab[]> {
    const result = await query(
      'SELECT * FROM cabs ORDER BY created_at DESC LIMIT $1 OFFSET $2',
      [limit, offset]
    );
    return result.rows.map(this.mapRow);
  },

  mapRow(row: any): Cab {
    return {
      id: row.id,
      driverName: row.driver_name,
      driverPhone: row.driver_phone,
      licensePlate: row.license_plate,
      currentLat: parseFloat(row.current_lat),
      currentLng: parseFloat(row.current_lng),
      totalSeats: row.total_seats,
      availableSeats: row.available_seats,
      luggageCapacity: row.luggage_capacity,
      availableLuggageSpace: row.available_luggage_space,
      status: row.status,
      geohash: row.geohash,
      version: row.version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },
};