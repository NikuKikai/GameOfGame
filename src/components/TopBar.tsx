import { useEffect, useState } from 'react';
import { FaArrowsRotate, FaForwardStep, FaPause, FaPlay } from 'react-icons/fa6';
import { useWorkbenchStore } from '../store/useWorkbenchStore';

export function TopBar() {
  const stepTimeline = useWorkbenchStore((state) => state.stepTimeline);
  const resetSample = useWorkbenchStore((state) => state.resetSample);
  const currentTick = useWorkbenchStore((state) => state.currentTick);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!isPlaying) {
      return undefined;
    }

    let frameId = 0;

    function step() {
      useWorkbenchStore.getState().stepTimeline();
      frameId = window.requestAnimationFrame(step);
    }

    frameId = window.requestAnimationFrame(step);

    return () => window.cancelAnimationFrame(frameId);
  }, [isPlaying]);

  return (
    <header className="topbar">
      <div className="topbarTitle">Formal System V2</div>
      <div className="topbarGroup">
        <div className="tickReadout" title="Current simulation tick.">
          tick {currentTick}
        </div>
        <button
          className="iconButton"
          onClick={stepTimeline}
          title="Advance active timeline trigger instances by one tick."
          type="button"
        >
          <FaForwardStep />
        </button>
        <button
          className="iconButton"
          onClick={() => setIsPlaying((value) => !value)}
          title="Toggle continuous simulation playback."
          type="button"
        >
          {isPlaying ? <FaPause /> : <FaPlay />}
        </button>
        <button
          className="iconButton"
          onClick={() => {
            setIsPlaying(false);
            resetSample();
          }}
          title="Reset graph state and node parameters."
          type="button"
        >
          <FaArrowsRotate />
        </button>
      </div>
    </header>
  );
}
