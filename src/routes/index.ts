import { Router } from 'express';
import passengerRoutes from './passenger.routes';
import cabRoutes from './cab.routes';
import rideRequestRoutes from './rideRequest.routes';
import poolRoutes from './pool.routes';
import pricingRoutes from './pricing.routes';

const router = Router();

router.use('/passengers', passengerRoutes);
router.use('/cabs', cabRoutes);
router.use('/ride-requests', rideRequestRoutes);
router.use('/pools', poolRoutes);
router.use('/pricing', pricingRoutes);

router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Airport Ride Pooling API is running',
    timestamp: new Date(),
  });
});

export default router;