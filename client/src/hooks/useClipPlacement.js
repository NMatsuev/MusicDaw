import { useCallback } from 'react';
import { createTrack } from '../utils/model.js';
import { secToTicks, uid } from '../utils/ticks.js';
import { useProjectDispatch, useProjectRef } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';

// Размещение аудиофайла на таймлайне: на указанную или выбранную аудиодорожку,
// а если аудиодорожек нет — создаётся новая
export function useClipPlacement() {
  const ref = useProjectRef();
  const dispatch = useProjectDispatch();
  const { uiRef, setUi } = useUi();

  return useCallback((fileId, durationSec, { trackId, start = 0 } = {}) => {
    const project = ref.current.project;
    const audio = project.tracks.filter((t) => t.type === 'audio');
    let target = project.tracks.find((t) => t.id === trackId && t.type === 'audio')
      || audio.find((t) => t.id === uiRef.current.selectedTrackId)
      || audio[0];
    if (!target) {
      target = createTrack('audio', project.tracks.length);
      dispatch({ type: 'ADD_TRACK', track: target });
    }
    const clip = { id: uid(), fileId, start: Math.max(0, Math.round(start)), offset: 0, duration: durationSec };
    dispatch({ type: 'ADD_CLIP', trackId: target.id, clip });
    setUi({ selectedTrackId: target.id, selectedClipId: clip.id });
    return clip;
  }, [ref, dispatch, uiRef, setUi]);
}

export const clipLenTicks = (clip, bpm) => secToTicks(clip.duration, bpm);
