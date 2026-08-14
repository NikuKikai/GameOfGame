import { FaArrowsRotate, FaPlay } from 'react-icons/fa6';
import { useWorkbenchStore } from '../store/useWorkbenchStore';

export function TopBar() {
  const triggerManual = useWorkbenchStore((state) => state.triggerManual);
  const resetSample = useWorkbenchStore((state) => state.resetSample);

  return (
    <header className="topbar">
      <div className="topbarTitle">Formal System V2</div>
      <div className="topbarGroup">
        <button
          className="iconButton"
          onClick={triggerManual}
          title="Fire the manual trigger and run the graph phases."
          type="button"
        >
          <FaPlay />
        </button>
        <button
          className="iconButton"
          onClick={resetSample}
          title="Reset graph state and node parameters."
          type="button"
        >
          <FaArrowsRotate />
        </button>
      </div>
    </header>
  );
}
