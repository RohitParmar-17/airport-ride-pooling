import { Router } from 'express';
import { CabController } from '../controllers';
import { validateCreateCab, validateUpdateLocation, validateUUID } from '../middlewares/validate';

const router = Router();

router.post('/', validateCreateCab, CabController.create);
router.get('/', CabController.getAll);
router.get('/available', CabController.getAvailable);
router.get('/nearby', CabController.getNearby);
router.get('/:id', validateUUID('id'), CabController.getById);
router.patch('/:id/location', validateUUID('id'), validateUpdateLocation, CabController.updateLocation);
router.patch('/:id/status', validateUUID('id'), CabController.updateStatus);

export default router;