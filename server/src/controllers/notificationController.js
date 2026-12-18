import { AppError } from '../middleware/errors.js';
import * as notifications from '../services/notificationService.js';

const idOf = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new AppError(404, 'not_found', 'Уведомление не найдено');
  return id;
};

export const list = async (req, res, next) => {
  try { res.json(await notifications.list(req.userId, req.query)); } catch (e) { next(e); }
};
export const markRead = async (req, res, next) => {
  try { await notifications.markRead(req.userId, idOf(req)); res.status(204).end(); } catch (e) { next(e); }
};
export const markAllRead = async (req, res, next) => {
  try { await notifications.markAllRead(req.userId); res.status(204).end(); } catch (e) { next(e); }
};
export const remove = async (req, res, next) => {
  try { await notifications.remove(req.userId, idOf(req)); res.status(204).end(); } catch (e) { next(e); }
};
export const removeAll = async (req, res, next) => {
  try { await notifications.removeAll(req.userId); res.status(204).end(); } catch (e) { next(e); }
};
