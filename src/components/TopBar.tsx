import { FaArrowsRotate, FaBolt, FaPlay } from 'react-icons/fa6';
import { useWorkbenchStore } from '../store/useWorkbenchStore';

export function TopBar() {
  const actors = useWorkbenchStore((state) => state.actors);
  const sourceActorId = useWorkbenchStore((state) => state.sourceActorId);
  const targetActorId = useWorkbenchStore((state) => state.targetActorId);
  const selectSourceActor = useWorkbenchStore((state) => state.selectSourceActor);
  const selectTargetActor = useWorkbenchStore((state) => state.selectTargetActor);
  const triggerBurstSlash = useWorkbenchStore((state) => state.triggerBurstSlash);
  const resetSample = useWorkbenchStore((state) => state.resetSample);

  return (
    <header className="topbar">
      <div className="topbarGroup">
        <select
          className="selectField"
          value={sourceActorId}
          onChange={(event) => selectSourceActor(event.target.value)}
          title="Select the current source actor."
        >
          {actors.map((actor) => (
            <option key={actor.id} value={actor.id}>
              {actor.label}
            </option>
          ))}
        </select>
        <select
          className="selectField"
          value={targetActorId}
          onChange={(event) => selectTargetActor(event.target.value)}
          title="Select the current target actor."
        >
          {actors.map((actor) => (
            <option key={actor.id} value={actor.id}>
              {actor.label}
            </option>
          ))}
        </select>
      </div>
      <div className="topbarGroup">
        <button
          className="iconButton"
          onClick={triggerBurstSlash}
          title="Trigger the sample Burst Slash source. This runs the current action against the selected target actor."
          type="button"
        >
          <FaPlay />
        </button>
        <button
          className="iconButton"
          onClick={triggerBurstSlash}
          title="Run the same sample action through the shared source path again. This is the current first-pass simulation button."
          type="button"
        >
          <FaBolt />
        </button>
        <button
          className="iconButton"
          onClick={resetSample}
          title="Reset the sample data, value instances, and focus selection."
          type="button"
        >
          <FaArrowsRotate />
        </button>
      </div>
    </header>
  );
}
