import { Request, Response, NextFunction } from 'express';
import { AppError } from './errorHandler';

export const validateCreatePassenger = (req: Request, res: Response, next: NextFunction) => {
  const { name, phone } = req.body;

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    throw new AppError('Name is required and must be at least 2 characters', 400);
  }

  if (!phone || typeof phone !== 'string' || phone.trim().length < 10) {
    throw new AppError('Valid phone number is required', 400);
  }

  next();
};

export const validateCreateCab = (req: Request, res: Response, next: NextFunction) => {
  const { driverName, driverPhone, licensePlate, currentLat, currentLng } = req.body;

  if (!driverName || typeof driverName !== 'string') {
    throw new AppError('Driver name is required', 400);
  }

  if (!driverPhone || typeof driverPhone !== 'string') {
    throw new AppError('Driver phone is required', 400);
  }

  if (!licensePlate || typeof licensePlate !== 'string') {
    throw new AppError('License plate is required', 400);
  }

  if (typeof currentLat !== 'number' || currentLat < -90 || currentLat > 90) {
    throw new AppError('Valid latitude is required (-90 to 90)', 400);
  }

  if (typeof currentLng !== 'number' || currentLng < -180 || currentLng > 180) {
    throw new AppError('Valid longitude is required (-180 to 180)', 400);
  }

  next();
};

export const validateCreateRideRequest = (req: Request, res: Response, next: NextFunction) => {
  const { passengerId, pickupLat, pickupLng, dropoffLat, dropoffLng } = req.body;

  if (!passengerId || typeof passengerId !== 'string') {
    throw new AppError('Passenger ID is required', 400);
  }

  if (typeof pickupLat !== 'number' || pickupLat < -90 || pickupLat > 90) {
    throw new AppError('Valid pickup latitude is required', 400);
  }

  if (typeof pickupLng !== 'number' || pickupLng < -180 || pickupLng > 180) {
    throw new AppError('Valid pickup longitude is required', 400);
  }

  if (typeof dropoffLat !== 'number' || dropoffLat < -90 || dropoffLat > 90) {
    throw new AppError('Valid dropoff latitude is required', 400);
  }

  if (typeof dropoffLng !== 'number' || dropoffLng < -180 || dropoffLng > 180) {
    throw new AppError('Valid dropoff longitude is required', 400);
  }

  next();
};

export const validateUpdateLocation = (req: Request, res: Response, next: NextFunction) => {
  const { currentLat, currentLng } = req.body;

  if (typeof currentLat !== 'number' || currentLat < -90 || currentLat > 90) {
    throw new AppError('Valid latitude is required', 400);
  }

  if (typeof currentLng !== 'number' || currentLng < -180 || currentLng > 180) {
    throw new AppError('Valid longitude is required', 400);
  }

  next();
};

export const validatePriceEstimate = (req: Request, res: Response, next: NextFunction) => {
  const { pickupLat, pickupLng, dropoffLat, dropoffLng } = req.body;

  if (typeof pickupLat !== 'number' || typeof pickupLng !== 'number') {
    throw new AppError('Valid pickup coordinates are required', 400);
  }

  if (typeof dropoffLat !== 'number' || typeof dropoffLng !== 'number') {
    throw new AppError('Valid dropoff coordinates are required', 400);
  }

  next();
};

export const validateUUID = (paramName: string) => (req: Request, res: Response, next: NextFunction) => {
  const id = req.params[paramName];
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!id || !uuidRegex.test(id)) {
    throw new AppError(`Invalid ${paramName}`, 400);
  }

  next();
};