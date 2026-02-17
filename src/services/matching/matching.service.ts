import { CabModel, RideRequestModel, PoolGroupModel, PoolMemberModel } from '../../models';
import { RedisService } from '../redis.service';
import { GeoService } from '../geo.service';
import { PricingService } from '../pricing.service';
import { AssignmentService } from './assignment.service';
import { MatchingResult, CabAssignment } from '../../types';
import { config } from '../../config';

export const MatchingService = {
  isRunning: false,
  intervalId: null as NodeJS.Timeout | null,

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;

    console.log(`Starting matching engine with ${config.matching.intervalMs}ms interval`);

    this.intervalId = setInterval(async () => {
      try {
        await this.runMatchingCycle();
      } catch (error) {
        console.error('Matching cycle error:', error);
      }
    }, config.matching.intervalMs);
  },

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isRunning = false;
    console.log('Matching engine stopped');
  },

  async runMatchingCycle(): Promise<MatchingResult> {
    console.log('Running matching cycle...');

    const pendingRequests = await RideRequestModel.findPending();
    const availableCabs = await CabModel.findAvailable();

    await RedisService.setDemandSupply(pendingRequests.length, availableCabs.length);

    if (pendingRequests.length === 0) {
      console.log('No pending requests');
      return { assignments: [], unmatchedRequests: [], timestamp: new Date() };
    }

    if (availableCabs.length === 0) {
      console.log('No available cabs');
      return { assignments: [], unmatchedRequests: pendingRequests, timestamp: new Date() };
    }

    console.log(`Processing ${pendingRequests.length} requests with ${availableCabs.length} cabs`);

    const result = await AssignmentService.runMatching(pendingRequests, availableCabs);

    for (const assignment of result.assignments) {
      await this.processAssignment(assignment);
    }

    console.log(`Matched ${result.assignments.length} pools, ${result.unmatchedRequests.length} unmatched`);

    return result;
  },

  async processAssignment(assignment: CabAssignment): Promise<void> {
    const { cab, pool } = assignment;

    const cabLocked = await RedisService.acquireCabLock(cab.id);
    if (!cabLocked) {
      console.log(`Could not acquire lock for cab ${cab.id}`);
      return;
    }

    try {
      const requestLocks: string[] = [];
      for (const request of pool.requests) {
        const locked = await RedisService.acquireRequestLock(request.id);
        if (!locked) {
          for (const id of requestLocks) {
            await RedisService.releaseRequestLock(id);
          }
          return;
        }
        requestLocks.push(request.id);
      }

      try {
        const freshCab = await CabModel.findById(cab.id);
        if (!freshCab || freshCab.status !== 'available') {
          return;
        }
        if (freshCab.availableSeats < pool.totalPassengers || freshCab.availableLuggageSpace < pool.totalLuggage) {
          return;
        }

        const poolGroup = await PoolGroupModel.create(
          cab.id,
          pool.totalPassengers,
          pool.totalLuggage,
          pool.totalDistanceKm,
          pool.optimizedRoute
        );

        const surgeMultiplier = await PricingService.calculateSurgeMultiplier();
        const poolDiscount = PricingService.calculatePoolDiscount(pool.requests.length);

        for (const request of pool.requests) {
          const actualDistance = GeoService.calculateIndividualDistance(request, pool.optimizedRoute);
          const detourPercentage = GeoService.calculateDetourPercentage(request.directDistanceKm, actualDistance);

          const pricing = PricingService.calculatePrice({
            distanceKm: actualDistance,
            surgeMultiplier,
            poolDiscount,
            detourPercentage,
          });

          const pickupOrder = pool.optimizedRoute.findIndex(s => s.requestId === request.id && s.type === 'pickup') + 1;
          const dropoffOrder = pool.optimizedRoute.findIndex(s => s.requestId === request.id && s.type === 'dropoff') + 1;

          await PoolMemberModel.create({
            poolGroupId: poolGroup.id,
            rideRequestId: request.id,
            pickupOrder,
            dropoffOrder,
            actualDistanceKm: actualDistance,
            detourPercentage,
            basePrice: pricing.basePrice,
            surgeMultiplier,
            poolDiscount,
            finalPrice: pricing.finalPrice,
          });

          await RideRequestModel.updateStatus(request.id, 'matched', request.version);
        }

        await CabModel.updateAvailability(
          cab.id,
          freshCab.availableSeats - pool.totalPassengers,
          freshCab.availableLuggageSpace - pool.totalLuggage,
          freshCab.version
        );

        await CabModel.updateStatus(cab.id, 'en_route');
        await PoolGroupModel.updateStatus(poolGroup.id, 'confirmed', poolGroup.version);

      } finally {
        for (const id of requestLocks) {
          await RedisService.releaseRequestLock(id);
        }
      }

    } finally {
      await RedisService.releaseCabLock(cab.id);
    }
  },

  async triggerManualMatching(): Promise<MatchingResult> {
    return this.runMatchingCycle();
  },
};