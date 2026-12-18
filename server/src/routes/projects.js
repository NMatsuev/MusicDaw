import { Router } from 'express';
import { authRequired } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { upload, requireProjectOwner } from '../middleware/upload.js';
import { createProjectSchema, projectDocSchema } from '../schemas/project.js';
import * as ctrl from '../controllers/projectController.js';
import * as samples from '../controllers/sampleController.js';

const router = Router();
router.use(authRequired);

router.get('/', ctrl.list);
router.post('/', validate(createProjectSchema), ctrl.create);
router.get('/:id', ctrl.get);
router.put('/:id', validate(projectDocSchema), ctrl.save);
router.delete('/:id', ctrl.remove);
router.post('/:id/samples', requireProjectOwner, upload.single('file'), samples.upload);

export default router;
