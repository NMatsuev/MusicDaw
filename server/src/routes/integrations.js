import { Router } from 'express';
import { authRequired } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { integrationLimiter } from '../middleware/rateLimit.js';
import { freesoundSearchQuery } from '../schemas/project.js';
import * as ctrl from '../controllers/integrationController.js';

const router = Router();
router.use(authRequired);

router.get('/status', ctrl.status);
router.get('/freesound/search', integrationLimiter, validate(freesoundSearchQuery, 'query'), ctrl.freesoundSearch);

export default router;
