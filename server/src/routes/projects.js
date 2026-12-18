import { Router } from 'express';
import { authRequired } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { upload, requireProjectOwner } from '../middleware/upload.js';
import { createProjectSchema, projectDocSchema, projectListQuery, freesoundImportSchema } from '../schemas/project.js';
import * as ctrl from '../controllers/projectController.js';
import * as samples from '../controllers/sampleController.js';
import * as integrations from '../controllers/integrationController.js';
import { integrationLimiter } from '../middleware/rateLimit.js';

const router = Router();
router.use(authRequired);

router.get('/', validate(projectListQuery, 'query'), ctrl.list);
router.post('/', validate(createProjectSchema), ctrl.create);
router.get('/:id', ctrl.get);
router.put('/:id', validate(projectDocSchema), ctrl.save);
router.delete('/:id', ctrl.remove);
router.post('/:id/samples', requireProjectOwner, upload.single('file'), samples.upload);
router.post('/:id/samples/import', integrationLimiter, requireProjectOwner, validate(freesoundImportSchema), integrations.freesoundImport);

export default router;
