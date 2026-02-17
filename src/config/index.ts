import dotenv from 'dotenv';
dotenv.config();

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'ride_pooling',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    connectionString: process.env.DATABASE_URL,
  },
  
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  
  matching: {
    intervalMs: parseInt(process.env.MATCHING_INTERVAL_MS || '30000', 10),
    maxDetourTolerance: parseFloat(process.env.MAX_DETOUR_TOLERANCE || '0.3'),
    maxPassengersPerCab: parseInt(process.env.MAX_PASSENGERS_PER_CAB || '4', 10),
    maxLuggagePerCab: parseInt(process.env.MAX_LUGGAGE_PER_CAB || '6', 10),
    searchRadiusKm: parseFloat(process.env.SEARCH_RADIUS_KM || '5'),
  },
  
  pricing: {
    baseFare: parseFloat(process.env.BASE_FARE || '50'),
    ratePerKm: parseFloat(process.env.RATE_PER_KM || '12'),
    poolDiscountPerPassenger: parseFloat(process.env.POOL_DISCOUNT_PER_PASSENGER || '0.10'),
    maxSurgeMultiplier: parseFloat(process.env.MAX_SURGE_MULTIPLIER || '3.0'),
  },
};