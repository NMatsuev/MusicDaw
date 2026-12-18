import { createContext, useContext, useMemo, useReducer, useRef } from 'react';
import { initialProjectState, projectReducer } from './projectReducer.js';

const StateCtx = createContext(null);
const DispatchCtx = createContext(null);
const RefCtx = createContext(null);

export const useProjectState = () => useContext(StateCtx);
export const useProjectDispatch = () => useContext(DispatchCtx);
// ref с актуальным состоянием — для аудио-движка, таймеров и обработчиков событий
export const useProjectRef = () => useContext(RefCtx);

export function ProjectProvider({ children }) {
  const [state, dispatch] = useReducer(projectReducer, initialProjectState);
  const ref = useRef(state);
  ref.current = state;
  const stableRef = useMemo(() => ref, []);
  return (
    <DispatchCtx.Provider value={dispatch}>
      <RefCtx.Provider value={stableRef}>
        <StateCtx.Provider value={state}>{children}</StateCtx.Provider>
      </RefCtx.Provider>
    </DispatchCtx.Provider>
  );
}
