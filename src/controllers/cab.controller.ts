import { Request, Response } from 'express';
import { CabModel } from '../models';
import { RedisService } from '../services';
import { AppError, asyncHandler } from '../middlewares/errorHandler';

export const CabController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const { driverName, driverPhone, licensePlate, currentLat, currentLng, totalSeats, luggageCapacity } = req.body;

    const cab = await CabModel.create({
      driverName,
      driverPhone,
      licensePlate,
      currentLat,
      currentLng,
      totalSeats,
      luggageCapacity,
    });

    await RedisService.updateCabLocation(cab.id, currentLat, currentLng);

    res.status(201).json({
      success: true,
      data: cab,
    });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const cab = await CabModel.findById(req.params.id);

    if (!cab) {
      throw new AppError('Cab not found', 404);
    }

    res.json({
      success: true,
      data: cab,
    });
  }),

  getAll: asyncHandler(async (req: Request, res: Response) => {
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const cabs = await CabModel.findAll(limit, offset);

    res.json({
      success: true,
      data: cabs,
      limit,
      offset,
    });
  }),

  getAvailable: asyncHandler(async (req: Request, res: Response) => {
    const cabs = await CabModel.findAvailable();

    res.json({
      success: true,
      data: cabs,
      count: cabs.length,
    });
  }),

  getNearby: asyncHandler(async (req: Request, res: Response) => {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    const radius = parseFloat(req.query.radius as string) || 5;

    if (isNaN(lat) || isNaN(lng)) {
      throw new AppError('Valid lat and lng query parameters are required', 400);
    }

    const cabs = await CabModel.findNearby(lat, lng, radius);

    res.json({
      success: true,
      data: cabs,
      count: cabs.length,
    });
  }),

  updateLocation: asyncHandler(async (req: Request, res: Response) => {
    const { currentLat, currentLng } = req.body;

    const cab = await CabModel.updateLocation(req.params.id, { currentLat, currentLng });

    if (!cab) {
      throw new AppError('Cab not found', 404);
    }

    await RedisService.updateCabLocation(cab.id, currentLat, currentLng);

    res.json({
      success: true,
      data: cab,
    });
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    const { status } = req.body;
    const validStatuses = ['available', 'en_route', 'busy', 'offline'];

    if (!validStatuses.includes(status)) {
      throw new AppError('Invalid status', 400);
    }

    const cab = await CabModel.updateStatus(req.params.id, status);

    if (!cab) {
      throw new AppError('Cab not found', 404);
    }

    if (status === 'offline') {
      await RedisService.removeCabLocation(cab.id);
    } else {
      await RedisService.updateCabLocation(cab.id, cab.currentLat, cab.currentLng);
    }

    res.json({
      success: true,
      data: cab,
    });
  }),
};