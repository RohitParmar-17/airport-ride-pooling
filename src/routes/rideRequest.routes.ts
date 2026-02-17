import { Router } from 'express';
import { RideRequestController } from '../controllers';
import { validateCreateRideRequest, validateUUID } from '../middlewares/validate';

const router = Router();

router.post('/', validateCreateRideRequest, RideRequestController.create);
router.get('/', RideRequestController.getAll);
router.get('/pending', RideRequestController.getPending);
router.get('/passenger/:passengerId', validateUUID('passengerId'), RideRequestController.getByPassenger);
router.get('/:id', validateUUID('id'), RideRequestController.getById);
router.post('/:id/cancel', validateUUID('id'), RideRequestController.cancel);

export default router;