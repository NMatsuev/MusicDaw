import { useCallback, useEffect } from 'react';
import { api } from '../api/client.js';
import { useProjectDispatch, useProjectRef } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';

const AUTOSAVE_MS = 30000;

// Сохранение проекта целиком (кнопка «Сохранить» и автосохранение каждые 30 секунд)
export function useSave() {
  const ref = useProjectRef();
  const dispatch = useProjectDispatch();
  const { notify } = useUi();

  const save = useCallback(async () => {
    const s = ref.current;
    if (!s.project || s.saving) return;
    dispatch({ type: 'SET_SAVING', saving: true });
    try {
      const r = await api.saveProject(s.project.id, s.project);
      dispatch({ type: 'MARK_SAVED', rev: s.rev, updatedAt: r.updatedAt });
    } catch (e) {
      dispatch({ type: 'SET_SAVING', saving: false });
      notify(`Не удалось сохранить: ${e.message}`);
    }
  }, [ref, dispatch, notify]);

  useEffect(() => {
    const id = setInterval(() => {
      const s = ref.current;
      if (s.dirty && !s.saving) save();
    }, AUTOSAVE_MS);
    return () => clearInterval(id);
  }, [ref, save]);

  useEffect(() => {
    const warn = (e) => { if (ref.current.dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [ref]);

  return save;
}
