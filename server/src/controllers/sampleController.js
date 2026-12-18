import { AppError } from '../middleware/errors.js';
import { sampleMetaSchema } from '../schemas/project.js';
import * as samples from '../services/sampleService.js';

export const upload = async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, 'validation_error', 'Поле file обязательно');
    const meta = sampleMetaSchema.parse(req.body);
    res.status(201).json(await samples.store(req.userId, Number(req.params.id), req.file, meta));
  } catch (e) {
    await samples.discardTemp(req.file);
    next(e);
  }
};

export const download = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new AppError(404, 'not_found', 'Файл не найден');
    const { abs, mime } = await samples.locate(req.userId, id);
    res.type(mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(abs, (err) => { if (err) next(new AppError(404, 'not_found', 'Файл не найден')); });
  } catch (e) { next(e); }
};
