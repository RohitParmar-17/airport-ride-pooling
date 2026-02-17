import { RedisService } from './redis.service';
import { GeoService } from './geo.service';
import { config } from '../config';
import { query } from '../config/database';

interface PriceCalculationInput {
  distanceKm: number;
  surgeMultiplier: number;
  poolDiscount: number;
  detourPercentage: number;
}

interface PriceEstimate {
  basePrice: number;
  distanceCharge: number;
  surgeMultiplier: number;
  surgeAmount: number;
  poolDiscount: number;
  discountAmount: number;
  detourCompensation: number;
  finalPrice: number;
  currency: string;
}

interface PriceEstimateRequest {
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  passengerCount?: number;
  isPooled?: boolean;
}

export const PricingService = {
  calculatePrice(input: PriceCalculationInput): { basePrice: number; finalPrice: number } {
    const { distanceKm, surgeMultiplier, poolDiscount, detourPercentage } = input;
    const { baseFare, ratePerKm } = config.pricing;

    const basePrice = baseFare + (distanceKm * ratePerKm);
    const afterSurge = basePrice * surgeMultiplier;
    const afterDiscount = afterSurge * (1 - poolDiscount);
    const detourCompensation = detourPercentage > 0 ? afterDiscount * detourPercentage * 0.5 : 0;
    const finalPrice = Math.max(afterDiscount - detourCompensation, baseFare);

    return {
      basePrice: Math.round(basePrice * 100) / 100,
      finalPrice: Math.round(finalPrice * 100) / 100,
    };
  },

  async calculateSurgeMultiplier(): Promise<number> {
    const { demand, supply } = await RedisService.getDemandSupply();

    if (supply === 0) return config.pricing.maxSurgeMultiplier;
    
    const ratio = demand / supply;

    let surge: number;
    if (ratio < 0.5) {
      surge = 1.0;
    } else if (ratio < 1) {
      surge = 1.0 + (ratio - 0.5);
    } else if (ratio < 2) {
      surge = 1.5 + (ratio - 1) * 0.5;
    } else {
      surge = Math.min(2.0 + (ratio - 2) * 0.25, config.pricing.maxSurgeMultiplier);
    }

    return Math.round(surge * 100) / 100;
  },

  calculatePoolDiscount(poolSize: number): number {
    if (poolSize <= 1) return 0;
    const discount = (poolSize - 1) * config.pricing.poolDiscountPerPassenger;
    return Math.min(discount, 0.3);
  },

  async getEstimate(request: PriceEstimateRequest): Promise<PriceEstimate> {
    const distanceKm = GeoService.calculateDistance(
      request.pickupLat,
      request.pickupLng,
      request.dropoffLat,
      request.dropoffLng
    );

    const surgeMultiplier = await this.calculateSurgeMultiplier();
    const poolDiscount = request.isPooled ? this.calculatePoolDiscount(2) : 0;

    const { baseFare, ratePerKm } = config.pricing;

    const basePrice = baseFare;
    const distanceCharge = distanceKm * ratePerKm;
    const subtotal = basePrice + distanceCharge;
    const surgeAmount = subtotal * (surgeMultiplier - 1);
    const afterSurge = subtotal + surgeAmount;
    const discountAmount = afterSurge * poolDiscount;
    const finalPrice = afterSurge - discountAmount;

    return {
      basePrice: Math.round(basePrice * 100) / 100,
      distanceCharge: Math.round(distanceCharge * 100) / 100,
      surgeMultiplier,
      surgeAmount: Math.round(surgeAmount * 100) / 100,
      poolDiscount,
      discountAmount: Math.round(discountAmount * 100) / 100,
      detourCompensation: 0,
      finalPrice: Math.round(finalPrice * 100) / 100,
      currency: 'INR',
    };
  },

  async getPooledVsNonPooledEstimate(request: PriceEstimateRequest): Promise<{
    pooled: PriceEstimate;
    nonPooled: PriceEstimate;
    savings: number;
    savingsPercentage: number;
  }> {
    const pooled = await this.getEstimate({ ...request, isPooled: true });
    const nonPooled = await this.getEstimate({ ...request, isPooled: false });

    const savings = nonPooled.finalPrice - pooled.finalPrice;
    const savingsPercentage = (savings / nonPooled.finalPrice) * 100;

    return {
      pooled,
      nonPooled,
      savings: Math.round(savings * 100) / 100,
      savingsPercentage: Math.round(savingsPercentage * 100) / 100,
    };
  },

  async logPricing(data: {
    rideRequestId: string;
    poolGroupId?: string;
    basePrice: number;
    distanceKm: number;
    surgeMultiplier: number;
    poolDiscount: number;
    detourCompensation: number;
    finalPrice: number;
  }): Promise<void> {
    const { demand, supply } = await RedisService.getDemandSupply();

    await query(
      `INSERT INTO pricing_logs (ride_request_id, pool_group_id, base_price, distance_km, surge_multiplier, pool_discount, detour_compensation, final_price, demand_count, supply_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        data.rideRequestId,
        data.poolGroupId,
        data.basePrice,
        data.distanceKm,
        data.surgeMultiplier,
        data.poolDiscount,
        data.detourCompensation,
        data.finalPrice,
        demand,
        supply,
      ]
    );
  },

  async getPricingAnalytics(startDate: Date, endDate: Date): Promise<{
    totalRides: number;
    averagePrice: number;
    averageSurge: number;
    averageDiscount: number;
    totalRevenue: number;
  }> {
    const result = await query(
      `SELECT 
        COUNT(*) as total_rides,
        AVG(final_price) as avg_price,
        AVG(surge_multiplier) as avg_surge,
        AVG(pool_discount) as avg_discount,
        SUM(final_price) as total_revenue
       FROM pricing_logs
       WHERE calculated_at BETWEEN $1 AND $2`,
      [startDate, endDate]
    );

    const row = result.rows[0];

    return {
      totalRides: parseInt(row.total_rides) || 0,
      averagePrice: parseFloat(row.avg_price) || 0,
      averageSurge: parseFloat(row.avg_surge) || 1,
      averageDiscount: parseFloat(row.avg_discount) || 0,
      totalRevenue: parseFloat(row.total_revenue) || 0,
    };
  },

  calculateFareBreakdown(
    distanceKm: number,
    surgeMultiplier: number,
    poolSize: number,
    detourPercentage: number
  ): {
    baseFare: number;
    distanceCharge: number;
    subtotal: number;
    surgeAmount: number;
    poolDiscount: number;
    discountAmount: number;
    detourCompensation: number;
    finalFare: number;
    perKmRate: number;
  } {
    const { baseFare, ratePerKm } = config.pricing;

    const distanceCharge = distanceKm * ratePerKm;
    const subtotal = baseFare + distanceCharge;
    const surgeAmount = subtotal * (surgeMultiplier - 1);
    const afterSurge = subtotal + surgeAmount;

    const poolDiscount = this.calculatePoolDiscount(poolSize);
    const discountAmount = afterSurge * poolDiscount;
    const afterDiscount = afterSurge - discountAmount;

    const detourCompensation = detourPercentage > 0 ? afterDiscount * detourPercentage * 0.5 : 0;
    const finalFare = Math.max(afterDiscount - detourCompensation, baseFare);

    return {
      baseFare: Math.round(baseFare * 100) / 100,
      distanceCharge: Math.round(distanceCharge * 100) / 100,
      subtotal: Math.round(subtotal * 100) / 100,
      surgeAmount: Math.round(surgeAmount * 100) / 100,
      poolDiscount: Math.round(poolDiscount * 100) / 100,
      discountAmount: Math.round(discountAmount * 100) / 100,
      detourCompensation: Math.round(detourCompensation * 100) / 100,
      finalFare: Math.round(finalFare * 100) / 100,
      perKmRate: ratePerKm,
    };
  },
};