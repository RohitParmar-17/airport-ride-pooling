import { Request, Response } from 'express';
import { RideRequestModel, PassengerModel, PoolGroupModel, PoolMemberModel, CabModel } from '../models';
import { RedisService } from '../services';
import { AppError, asyncHandler } from '../middlewares/errorHandler';
import { query } from '../config/database';

export const RideRequestController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const { passengerId, pickupLat, pickupLng, pickupAddress, dropoffLat, dropoffLng, dropoffAddress, passengerCount, luggageCount, maxDetourTolerance } = req.body;

    const passenger = await PassengerModel.findById(passengerId);
    if (!passenger) {
      throw new AppError('Passenger not found', 404);
    }

    const rideRequest = await RideRequestModel.create({
      passengerId,
      pickupLat,
      pickupLng,
      pickupAddress,
      dropoffLat,
      dropoffLng,
      dropoffAddress,
      passengerCount,
      luggageCount,
      maxDetourTolerance,
    });

    res.status(201).json({
      success: true,
      data: rideRequest,
      message: 'Ride request created. Waiting for matching.',
    });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const rideRequest = await RideRequestModel.findById(req.params.id);

    if (!rideRequest) {
      throw new AppError('Ride request not found', 404);
    }

    let poolInfo = null;
    if (rideRequest.status === 'matched' || rideRequest.status === 'in_progress') {
      const poolMember = await PoolMemberModel.findByRequest(rideRequest.id);
      if (poolMember) {
        const poolGroup = await PoolGroupModel.findById(poolMember.poolGroupId);
        const cab = poolGroup ? await CabModel.findById(poolGroup.cabId) : null;
        const members = poolGroup ? await PoolMemberModel.findByPool(poolGroup.id) : [];

        poolInfo = {
          poolGroup,
          cab,
          memberCount: members.length,
          pricing: {
            basePrice: poolMember.basePrice,
            surgeMultiplier: poolMember.surgeMultiplier,
            poolDiscount: poolMember.poolDiscount,
            finalPrice: poolMember.finalPrice,
          },
          pickupOrder: poolMember.pickupOrder,
          dropoffOrder: poolMember.dropoffOrder,
        };
      }
    }

    res.json({
      success: true,
      data: {
        rideRequest,
        poolInfo,
      },
    });
  }),

  getByPassenger: asyncHandler(async (req: Request, res: Response) => {
    const requests = await RideRequestModel.findByPassenger(req.params.passengerId);

    res.json({
      success: true,
      data: requests,
    });
  }),

  getPending: asyncHandler(async (req: Request, res: Response) => {
    const requests = await RideRequestModel.findPending();

    res.json({
      success: true,
      data: requests,
      count: requests.length,
    });
  }),

  cancel: asyncHandler(async (req: Request, res: Response) => {
    const { reason } = req.body;
    const requestId = req.params.id;

    const locked = await RedisService.acquireRequestLock(requestId);
    if (!locked) {
      throw new AppError('Request is being processed. Try again.', 423);
    }

    try {
      const rideRequest = await RideRequestModel.findById(requestId);

      if (!rideRequest) {
        throw new AppError('Ride request not found', 404);
      }

      if (rideRequest.status === 'completed' || rideRequest.status === 'cancelled') {
        throw new AppError(`Cannot cancel a ${rideRequest.status} request`, 400);
      }

      let refundAmount = 0;

      if (rideRequest.status === 'matched' || rideRequest.status === 'in_progress') {
        const poolMember = await PoolMemberModel.findByRequest(requestId);

        if (poolMember) {
          const poolGroup = await PoolGroupModel.findById(poolMember.poolGroupId);

          if (poolGroup) {
            refundAmount = poolMember.finalPrice * 0.8;

            await PoolMemberModel.deleteByRequest(requestId);

            const remainingMembers = await PoolMemberModel.findByPool(poolGroup.id);

            if (remainingMembers.length === 0) {
              await PoolGroupModel.updateStatus(poolGroup.id, 'cancelled', poolGroup.version);

              const cab = await CabModel.findById(poolGroup.cabId);
              if (cab) {
                await CabModel.updateAvailability(
                  cab.id,
                  cab.totalSeats,
                  cab.luggageCapacity,
                  cab.version
                );
                await CabModel.updateStatus(cab.id, 'available');
              }
            } else {
              const newTotalPassengers = remainingMembers.reduce((sum, m) => {
                return sum;
              }, 0);

              await PoolGroupModel.updatePassengerCount(
                poolGroup.id,
                poolGroup.totalPassengers - rideRequest.passengerCount,
                poolGroup.totalLuggage - rideRequest.luggageCount
              );

              const cab = await CabModel.findById(poolGroup.cabId);
              if (cab) {
                await CabModel.updateAvailability(
                  cab.id,
                  cab.availableSeats + rideRequest.passengerCount,
                  cab.availableLuggageSpace + rideRequest.luggageCount,
                  cab.version
                );
              }
            }
          }
        }
      }

      await RideRequestModel.updateStatus(requestId, 'cancelled', rideRequest.version);

      await query(
        `INSERT INTO cancellations (ride_request_id, pool_group_id, reason, cancelled_by, refund_amount)
         VALUES ($1, $2, $3, $4, $5)`,
        [requestId, null, reason || 'User cancelled', 'passenger', refundAmount]
      );

      res.json({
        success: true,
        message: 'Ride request cancelled successfully',
        data: {
          requestId,
          refundAmount,
        },
      });

    } finally {
      await RedisService.releaseRequestLock(requestId);
    }
  }),

  getAll: asyncHandler(async (req: Request, res: Response) => {
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const requests = await RideRequestModel.findAll(limit, offset);

    res.json({
      success: true,
      data: requests,
      limit,
      offset,
    });
  }),
};