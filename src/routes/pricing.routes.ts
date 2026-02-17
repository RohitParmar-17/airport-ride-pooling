import { Router } from 'express';
import { PricingController } from '../controllers';
import { validatePriceEstimate } from '../middlewares/validate';

const router = Router();

router.post('/estimate', validatePriceEstimate, PricingController.getEstimate);
router.get('/surge', PricingController.getSurgeMultiplier);
router.post('/breakdown', PricingController.getFareBreakdown);
router.get('/analytics', PricingController.getAnalytics);

export default router;