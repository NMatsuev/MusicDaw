import { useCallback } from 'react';
import { engine } from '../audio/AudioEngine.js';
import { useUi } from '../context/UiContext.jsx';

export function usePlayback() {
  const { setUi } = useUi();

  const play = useCallback(async () => {
    await engine.play();
    setUi({ playing: engine.isPlaying() });
  }, [setUi]);

  const stop = useCallback(() => {
    engine.stop();
    setUi({ playing: false });
  }, [setUi]);

  const toggle = useCallback(() => (engine.isPlaying() ? stop() : play()), [play, stop]);
  return { play, stop, toggle };
}
