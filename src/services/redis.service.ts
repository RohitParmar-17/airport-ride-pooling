import { redisClient } from '../config/redis';
import { Cab } from '../types';

const LOCK_TTL_MS = 5000;
const CAB_LOCATION_KEY = 'cab:locations';
const REQUEST_LOCK_PREFIX = 'lock:request:';
const CAB_LOCK_PREFIX = 'lock:cab:';

export const RedisService = {
  async acquireLock(key: string, ttlMs: number = LOCK_TTL_MS): Promise<boolean> {
    const result = await redisClient.set(key, '1', {
      NX: true,
      PX: ttlMs,
    });
    return result === 'OK';
  },

  async releaseLock(key: string): Promise<void> {
    await redisClient.del(key);
  },

  async acquireRequestLock(requestId: string): Promise<boolean> {
    return this.acquireLock(`${REQUEST_LOCK_PREFIX}${requestId}`);
  },

  async releaseRequestLock(requestId: string): Promise<void> {
    await this.releaseLock(`${REQUEST_LOCK_PREFIX}${requestId}`);
  },

  async acquireCabLock(cabId: string): Promise<boolean> {
    return this.acquireLock(`${CAB_LOCK_PREFIX}${cabId}`);
  },

  async releaseCabLock(cabId: string): Promise<void> {
    await this.releaseLock(`${CAB_LOCK_PREFIX}${cabId}`);
  },

  async updateCabLocation(cabId: string, lat: number, lng: number): Promise<void> {
    await redisClient.geoAdd(CAB_LOCATION_KEY, {
      longitude: lng,
      latitude: lat,
      member: cabId,
    });
  },

  async removeCabLocation(cabId: string): Promise<void> {
    await redisClient.zRem(CAB_LOCATION_KEY, cabId);
  },

  async findNearbyCabs(lat: number, lng: number, radiusKm: number): Promise<string[]> {
    const results = await redisClient.geoSearch(
      CAB_LOCATION_KEY,
      { longitude: lng, latitude: lat },
      { radius: radiusKm, unit: 'km' },
      { SORT: 'ASC' }
    );
    return results;
  },

  async getCabLocation(cabId: string): Promise<{ lat: number; lng: number } | null> {
  const positions = await redisClient.geoPos(CAB_LOCATION_KEY, cabId);
  if (positions && positions[0]) {
    const pos = positions[0] as { longitude: string | number; latitude: string | number };
    return {
      lng: Number(pos.longitude),
      lat: Number(pos.latitude),
    };
  }
  return null;
},
  async setWithExpiry(key: string, value: string, ttlSeconds: number): Promise<void> {
    await redisClient.setEx(key, ttlSeconds, value);
  },

  async get(key: string): Promise<string | null> {
    return redisClient.get(key);
  },

  async delete(key: string): Promise<void> {
    await redisClient.del(key);
  },

  async increment(key: string): Promise<number> {
    return redisClient.incr(key);
  },

  async setDemandSupply(demand: number, supply: number): Promise<void> {
    await redisClient.hSet('metrics:demand_supply', {
      demand: demand.toString(),
      supply: supply.toString(),
      updatedAt: Date.now().toString(),
    });
  },

  async getDemandSupply(): Promise<{ demand: number; supply: number }> {
    const data = await redisClient.hGetAll('metrics:demand_supply');
    return {
      demand: parseInt(data.demand || '0'),
      supply: parseInt(data.supply || '1'),
    };
  },

  async cachePoolGroup(poolId: string, data: any, ttlSeconds: number = 300): Promise<void> {
    await redisClient.setEx(`pool:${poolId}`, ttlSeconds, JSON.stringify(data));
  },

  async getCachedPoolGroup(poolId: string): Promise<any | null> {
    const data = await redisClient.get(`pool:${poolId}`);
    return data ? JSON.parse(data) : null;
  },

  async invalidatePoolCache(poolId: string): Promise<void> {
    await redisClient.del(`pool:${poolId}`);
  },
};