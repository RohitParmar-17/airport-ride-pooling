import { Request, Response } from 'express';
import { PricingService } from '../services';
import { asyncHandler } from '../middlewares/errorHandler';

export const PricingController = {
  getEstimate: asyncHandler(async (req: Request, res: Response) => {
    const { pickupLat, pickupLng, dropoffLat, dropoffLng, passengerCount } = req.body;

    const estimate = await PricingService.getPooledVsNonPooledEstimate({
      pickupLat,
      pickupLng,
      dropoffLat,
      dropoffLng,
      passengerCount,
    });

    res.json({
      success: true,
      data: estimate,
    });
  }),

  getSurgeMultiplier: asyncHandler(async (req: Request, res: Response) => {
    const surgeMultiplier = await PricingService.calculateSurgeMultiplier();

    res.json({
      success: true,
      data: {
        surgeMultiplier,
        timestamp: new Date(),
      },
    });
  }),

  getFareBreakdown: asyncHandler(async (req: Request, res: Response) => {
    const { distanceKm, surgeMultiplier, poolSize, detourPercentage } = req.body;

    const breakdown = PricingService.calculateFareBreakdown(
      distanceKm || 10,
      surgeMultiplier || 1,
      poolSize || 1,
      detourPercentage || 0
    );

    res.json({
      success: true,
      data: breakdown,
    });
  }),

  getAnalytics: asyncHandler(async (req: Request, res: Response) => {
    const startDate = new Date(req.query.startDate as string || Date.now() - 7 * 24 * 60 * 60 * 1000);
    const endDate = new Date(req.query.endDate as string || Date.now());

    const analytics = await PricingService.getPricingAnalytics(startDate, endDate);

    res.json({
      success: true,
      data: analytics,
    });
  }),
};