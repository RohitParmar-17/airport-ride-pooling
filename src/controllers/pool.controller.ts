import { Request, Response } from 'express';
import { PoolGroupModel, PoolMemberModel, CabModel, RideRequestModel } from '../models';
import { MatchingService } from '../services';
import { AppError, asyncHandler } from '../middlewares/errorHandler';

export const PoolController = {
  getById: asyncHandler(async (req: Request, res: Response) => {
    const poolGroup = await PoolGroupModel.findById(req.params.id);

    if (!poolGroup) {
      throw new AppError('Pool group not found', 404);
    }

    const members = await PoolMemberModel.findByPool(poolGroup.id);
    const cab = await CabModel.findById(poolGroup.cabId);

    const memberDetails = await Promise.all(
      members.map(async (member) => {
        const request = await RideRequestModel.findById(member.rideRequestId);
        return {
          ...member,
          request,
        };
      })
    );

    res.json({
      success: true,
      data: {
        poolGroup,
        cab,
        members: memberDetails,
      },
    });
  }),

  getByCab: asyncHandler(async (req: Request, res: Response) => {
    const pools = await PoolGroupModel.findByCab(req.params.cabId);

    res.json({
      success: true,
      data: pools,
    });
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    const { status } = req.body;
    const validStatuses = ['confirmed', 'in_progress', 'completed', 'cancelled'];

    if (!validStatuses.includes(status)) {
      throw new AppError('Invalid status', 400);
    }

    const poolGroup = await PoolGroupModel.findById(req.params.id);

    if (!poolGroup) {
      throw new AppError('Pool group not found', 404);
    }

    const updated = await PoolGroupModel.updateStatus(req.params.id, status, poolGroup.version);

    if (!updated) {
      throw new AppError('Failed to update pool status. Concurrent modification.', 409);
    }

    if (status === 'in_progress') {
      const members = await PoolMemberModel.findByPool(poolGroup.id);
      for (const member of members) {
        const request = await RideRequestModel.findById(member.rideRequestId);
        if (request) {
          await RideRequestModel.updateStatus(member.rideRequestId, 'in_progress', request.version);
        }
      }
      await CabModel.updateStatus(poolGroup.cabId, 'busy');
    }

    if (status === 'completed') {
      const members = await PoolMemberModel.findByPool(poolGroup.id);
      for (const member of members) {
        const request = await RideRequestModel.findById(member.rideRequestId);
        if (request) {
          await RideRequestModel.updateStatus(member.rideRequestId, 'completed', request.version);
        }
      }

      const cab = await CabModel.findById(poolGroup.cabId);
      if (cab) {
        await CabModel.updateAvailability(cab.id, cab.totalSeats, cab.luggageCapacity, cab.version);
        await CabModel.updateStatus(cab.id, 'available');
      }
    }

    res.json({
      success: true,
      data: updated,
    });
  }),

  triggerMatching: asyncHandler(async (req: Request, res: Response) => {
    const result = await MatchingService.triggerManualMatching();

    res.json({
      success: true,
      data: {
        assignmentsCount: result.assignments.length,
        unmatchedCount: result.unmatchedRequests.length,
        timestamp: result.timestamp,
      },
    });
  }),

  getMatchingStatus: asyncHandler(async (req: Request, res: Response) => {
    const pendingCount = await RideRequestModel.countByStatus('pending');
    const matchedCount = await RideRequestModel.countByStatus('matched');
    const availableCabs = await CabModel.findAvailable();

    res.json({
      success: true,
      data: {
        isRunning: MatchingService.isRunning,
        pendingRequests: pendingCount,
        matchedRequests: matchedCount,
        availableCabs: availableCabs.length,
      },
    });
  }),
};