import { AppError } from '../middleware/errors.js';
import * as freesound from '../services/freesoundService.js';
import * as mail from '../services/mailService.js';

export const status = (_req, res) => res.json({ freesound: freesound.isEnabled(), email: mail.isEnabled() });

export const freesoundSearch = async (req, res, next) => {
  try { res.json(await freesound.search(req.query)); } catch (e) { next(e); }
};

export const freesoundImport = async (req, res, next) => {
  try {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId < 1) throw new AppError(404, 'not_found', 'Проект не найден');
    res.status(201).json(await freesound.importSound(req.userId, projectId, req.body.soundId));
  } catch (e) { next(e); }
};
