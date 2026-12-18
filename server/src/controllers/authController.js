import * as auth from '../services/authService.js';

export const register = async (req, res, next) => {
  try { res.status(201).json(await auth.register(req.body)); } catch (e) { next(e); }
};

export const login = async (req, res, next) => {
  try { res.json(await auth.login(req.body)); } catch (e) { next(e); }
};
