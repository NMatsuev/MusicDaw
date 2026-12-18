import { AppError } from '../middleware/errors.js';
import * as projects from '../services/projectService.js';

const idOf = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new AppError(404, 'not_found', 'Проект не найден');
  return id;
};

export const list = async (req, res, next) => {
  try { res.json(await projects.list(req.userId, req.query)); } catch (e) { next(e); }
};

export const create = async (req, res, next) => {
  try {
    const doc = await projects.create(req.userId, req.body.name);
    res.status(201).location(`/api/projects/${doc.id}`).json(doc);
  } catch (e) { next(e); }
};

export const get = async (req, res, next) => {
  try { res.json(await projects.get(req.userId, idOf(req))); } catch (e) { next(e); }
};

export const save = async (req, res, next) => {
  try { res.json(await projects.save(req.userId, idOf(req), req.body, req.clientId)); } catch (e) { next(e); }
};

export const remove = async (req, res, next) => {
  try { await projects.remove(req.userId, idOf(req)); res.status(204).end(); } catch (e) { next(e); }
};
