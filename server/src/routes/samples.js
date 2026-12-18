import { Router } from 'express';
import { authRequired } from '../middleware/auth.js';
import * as samples from '../controllers/sampleController.js';

const router = Router();
router.get('/:id', authRequired, samples.download);
export default router;
