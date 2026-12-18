// Описание эффектов: ключи params совпадают с полем params в JSON-документе проекта
export const EFFECT_DEFS = {
  reverb: {
    label: 'Реверберация',
    params: [
      { key: 'decay', label: 'Затухание, с', min: 0.3, max: 6, step: 0.1, def: 2 },
      { key: 'mix', label: 'Микс', min: 0, max: 1, step: 0.01, def: 0.25 },
    ],
  },
  delay: {
    label: 'Дилей',
    params: [
      { key: 'time', label: 'Время, с', min: 0.05, max: 1.5, step: 0.005, def: 0.375 },
      { key: 'feedback', label: 'Обратная связь', min: 0, max: 0.9, step: 0.01, def: 0.35 },
      { key: 'mix', label: 'Микс', min: 0, max: 1, step: 0.01, def: 0.3 },
    ],
  },
  compressor: {
    label: 'Компрессор',
    params: [
      { key: 'threshold', label: 'Порог, дБ', min: -60, max: 0, step: 1, def: -24 },
      { key: 'ratio', label: 'Ratio', min: 1, max: 20, step: 0.5, def: 4 },
      { key: 'attack', label: 'Attack, с', min: 0, max: 1, step: 0.001, def: 0.003 },
      { key: 'release', label: 'Release, с', min: 0, max: 1, step: 0.01, def: 0.25 },
      { key: 'knee', label: 'Knee, дБ', min: 0, max: 40, step: 1, def: 30 },
    ],
  },
};

export const defaultParams = (type) =>
  Object.fromEntries(EFFECT_DEFS[type].params.map((p) => [p.key, p.def]));
