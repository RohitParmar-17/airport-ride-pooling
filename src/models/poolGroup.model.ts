import { query, getClient } from '../config/database';
import { PoolGroup, PoolMember, PoolStatus, RouteStop } from '../types';

export const PoolGroupModel = {
  async create(cabId: string, totalPassengers: number, totalLuggage: number, totalDistanceKm: number, optimizedRoute: RouteStop[]): Promise<PoolGroup> {
    const result = await query(
      `INSERT INTO pool_groups (cab_id, total_passengers, total_luggage, total_distance_km, optimized_route, status)
       VALUES ($1, $2, $3, $4, $5, 'forming')
       RETURNING *`,
      [cabId, totalPassengers, totalLuggage, totalDistanceKm, JSON.stringify(optimizedRoute)]
    );
    return this.mapRow(result.rows[0]);
  },

  async findById(id: string): Promise<PoolGroup | null> {
    const result = await query('SELECT * FROM pool_groups WHERE id = $1', [id]);
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async findByCab(cabId: string): Promise<PoolGroup[]> {
    const result = await query(
      `SELECT * FROM pool_groups WHERE cab_id = $1 ORDER BY created_at DESC`,
      [cabId]
    );
    return result.rows.map(this.mapRow);
  },

  async findActiveByRequest(requestId: string): Promise<PoolGroup | null> {
    const result = await query(
      `SELECT pg.* FROM pool_groups pg
       JOIN pool_members pm ON pg.id = pm.pool_group_id
       WHERE pm.ride_request_id = $1 AND pg.status NOT IN ('completed', 'cancelled')`,
      [requestId]
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async updateStatus(id: string, status: PoolStatus, version: number): Promise<PoolGroup | null> {
    let queryText = `UPDATE pool_groups SET status = $2, version = version + 1`;
    if (status === 'confirmed') {
      queryText += `, confirmed_at = CURRENT_TIMESTAMP`;
    } else if (status === 'completed') {
      queryText += `, completed_at = CURRENT_TIMESTAMP`;
    }
    queryText += ` WHERE id = $1 AND version = $3 RETURNING *`;
    const result = await query(queryText, [id, status, version]);
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async updateRoute(id: string, route: RouteStop[], totalDistanceKm: number): Promise<PoolGroup | null> {
    const result = await query(
      `UPDATE pool_groups SET optimized_route = $2, total_distance_km = $3 WHERE id = $1 RETURNING *`,
      [id, JSON.stringify(route), totalDistanceKm]
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async updatePassengerCount(id: string, totalPassengers: number, totalLuggage: number): Promise<PoolGroup | null> {
    const result = await query(
      `UPDATE pool_groups SET total_passengers = $2, total_luggage = $3 WHERE id = $1 RETURNING *`,
      [id, totalPassengers, totalLuggage]
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  mapRow(row: any): PoolGroup {
    return {
      id: row.id,
      cabId: row.cab_id,
      totalPassengers: row.total_passengers,
      totalLuggage: row.total_luggage,
      totalDistanceKm: parseFloat(row.total_distance_km || 0),
      optimizedRoute: row.optimized_route || [],
      status: row.status,
      createdAt: row.created_at,
      confirmedAt: row.confirmed_at,
      completedAt: row.completed_at,
      version: row.version,
    };
  },
};

export const PoolMemberModel = {
  async create(data: Omit<PoolMember, 'id' | 'createdAt'>): Promise<PoolMember> {
    const result = await query(
      `INSERT INTO pool_members (pool_group_id, ride_request_id, pickup_order, dropoff_order, actual_distance_km, detour_percentage, base_price, surge_multiplier, pool_discount, final_price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [data.poolGroupId, data.rideRequestId, data.pickupOrder, data.dropoffOrder, data.actualDistanceKm, data.detourPercentage, data.basePrice, data.surgeMultiplier, data.poolDiscount, data.finalPrice]
    );
    return this.mapRow(result.rows[0]);
  },

  async findByPool(poolGroupId: string): Promise<PoolMember[]> {
    const result = await query(
      'SELECT * FROM pool_members WHERE pool_group_id = $1 ORDER BY pickup_order',
      [poolGroupId]
    );
    return result.rows.map(this.mapRow);
  },

  async findByRequest(requestId: string): Promise<PoolMember | null> {
    const result = await query(
      'SELECT * FROM pool_members WHERE ride_request_id = $1',
      [requestId]
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  },

  async deleteByRequest(requestId: string): Promise<void> {
    await query('DELETE FROM pool_members WHERE ride_request_id = $1', [requestId]);
  },

  async deleteByPool(poolGroupId: string): Promise<void> {
    await query('DELETE FROM pool_members WHERE pool_group_id = $1', [poolGroupId]);
  },

  mapRow(row: any): PoolMember {
    return {
      id: row.id,
      poolGroupId: row.pool_group_id,
      rideRequestId: row.ride_request_id,
      pickupOrder: row.pickup_order,
      dropoffOrder: row.dropoff_order,
      estimatedPickupTime: row.estimated_pickup_time,
      estimatedDropoffTime: row.estimated_dropoff_time,
      actualDistanceKm: parseFloat(row.actual_distance_km),
      detourPercentage: parseFloat(row.detour_percentage),
      basePrice: parseFloat(row.base_price),
      surgeMultiplier: parseFloat(row.surge_multiplier),
      poolDiscount: parseFloat(row.pool_discount),
      finalPrice: parseFloat(row.final_price),
      createdAt: row.created_at,
    };
  },
};