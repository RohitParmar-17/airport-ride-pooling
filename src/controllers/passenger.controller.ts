import { Request, Response } from 'express';
import { PassengerModel } from '../models';
import { AppError, asyncHandler } from '../middlewares/errorHandler';

export const PassengerController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const { name, phone, email } = req.body;

    const existing = await PassengerModel.findByPhone(phone);
    if (existing) {
      throw new AppError('Phone number already registered', 409);
    }

    const passenger = await PassengerModel.create({ name, phone, email });

    res.status(201).json({
      success: true,
      data: passenger,
    });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const passenger = await PassengerModel.findById(req.params.id);

    if (!passenger) {
      throw new AppError('Passenger not found', 404);
    }

    res.json({
      success: true,
      data: passenger,
    });
  }),

  getAll: asyncHandler(async (req: Request, res: Response) => {
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const passengers = await PassengerModel.findAll(limit, offset);

    res.json({
      success: true,
      data: passengers,
      limit,
      offset,
    });
  }),
};