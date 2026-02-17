import { Router } from 'express';
import { PassengerController } from '../controllers';
import { validateCreatePassenger, validateUUID } from '../middlewares/validate';

const router = Router();

router.post('/', validateCreatePassenger, PassengerController.create);
router.get('/', PassengerController.getAll);
router.get('/:id', validateUUID('id'), PassengerController.getById);

export default router;