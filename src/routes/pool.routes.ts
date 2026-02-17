import { Router } from 'express';
import { PoolController } from '../controllers';
import { validateUUID } from '../middlewares/validate';

const router = Router();

router.get('/status', PoolController.getMatchingStatus);
router.post('/trigger-matching', PoolController.triggerMatching);
router.get('/cab/:cabId', validateUUID('cabId'), PoolController.getByCab);
router.get('/:id', validateUUID('id'), PoolController.getById);
router.patch('/:id/status', validateUUID('id'), PoolController.updateStatus);

export default router;