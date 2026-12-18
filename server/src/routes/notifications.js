import { Router } from 'express';
import { authRequired } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { notificationListQuery } from '../schemas/project.js';
import * as ctrl from '../controllers/notificationController.js';

const router = Router();
router.use(authRequired);

router.get('/', validate(notificationListQuery, 'query'), ctrl.list);
router.post('/read-all', ctrl.markAllRead);
router.patch('/:id/read', ctrl.markRead);
router.delete('/', ctrl.removeAll);
router.delete('/:id', ctrl.remove);

export default router;
