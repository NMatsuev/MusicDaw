import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const UiCtx = createContext(null);
export const useUi = () => useContext(UiCtx);

// Состояние интерфейса: только в памяти, в проект не входит
const initialUi = {
  selectedTrackId: null,
  selectedNoteIds: [],
  selectedClipId: null,
  pxPerBeat: 80, // масштаб Piano Roll, 40–320
  tlPxPerBeat: 20, // масштаб таймлайна
  snap: 120, // шаг привязки: 1/4=480, 1/8=240, 1/16=120, 1/32=60
  metronome: false,
  loopOn: false,
  loopRange: null, // { start, end } в тиках
  playing: false,
  recording: false,
  panel: 'synth', // synth | effects | samples
  toast: null,
};

export function UiProvider({ children }) {
  const [ui, setUiState] = useState(initialUi);
  const uiRef = useRef(ui);
  uiRef.current = ui;

  const setUi = useCallback((patch) => {
    setUiState((prev) => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }));
  }, []);

  const notify = useCallback((text, kind = 'error') => {
    setUiState((prev) => ({ ...prev, toast: { text, kind, id: Date.now() } }));
  }, []);

  const value = useMemo(() => ({ ui, setUi, uiRef, notify }), [ui, setUi, notify]);
  return <UiCtx.Provider value={value}>{children}</UiCtx.Provider>;
}
