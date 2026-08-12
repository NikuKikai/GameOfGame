import { FaBezierCurve, FaDiagramProject, FaDiamond, FaPerson, FaSignal, FaWaveSquare } from 'react-icons/fa6';
import { useWorkbenchStore } from '../store/useWorkbenchStore';

export function Sidebar() {
  const valueTypes = useWorkbenchStore((state) => state.valueTypes);
  const pipelineTemplates = useWorkbenchStore((state) => state.pipelineTemplates);
  const statusTemplates = useWorkbenchStore((state) => state.statusTemplates);
  const actors = useWorkbenchStore((state) => state.actors);
  const actions = useWorkbenchStore((state) => state.actions);
  const valueInstances = useWorkbenchStore((state) => state.valueInstances);
  const focus = useWorkbenchStore((state) => state.focus);
  const selectFocus = useWorkbenchStore((state) => state.selectFocus);

  return (
    <aside className="sidebar">
      <section className="panel">
        <div className="panelHeader">Common</div>
        <div className="navList">
          <button
            className={`navItem ${focus.mode === 'commonOverview' ? 'active' : ''}`}
            onClick={() => selectFocus({ mode: 'commonOverview' })}
            type="button"
            title="Open the common role model overview graph."
          >
            <FaDiagramProject />
            <span>Overview</span>
          </button>
          {valueTypes.map((entry) => (
            <button
              key={entry.id}
              className={`navItem ${focus.mode === 'valueType' && focus.valueTypeId === entry.id ? 'active' : ''}`}
              onClick={() => selectFocus({ mode: 'valueType', valueTypeId: entry.id })}
              type="button"
              title="Open the selected value type definition."
            >
              <FaDiamond />
              <span>{entry.label}</span>
            </button>
          ))}
          {pipelineTemplates.map((entry) => (
            <button
              key={entry.id}
              className={`navItem ${focus.mode === 'pipelineTemplate' && focus.pipelineId === entry.id ? 'active' : ''}`}
              onClick={() => selectFocus({ mode: 'pipelineTemplate', pipelineId: entry.id })}
              type="button"
              title="Open the selected pipeline template."
            >
              <FaBezierCurve />
              <span>{entry.label}</span>
            </button>
          ))}
          {statusTemplates.map((entry) => (
            <button
              key={entry.id}
              className={`navItem ${focus.mode === 'statusTemplate' && focus.statusTemplateId === entry.id ? 'active' : ''}`}
              onClick={() =>
                selectFocus({ mode: 'statusTemplate', statusTemplateId: entry.id })
              }
              type="button"
              title="Open the selected status template."
            >
              <FaSignal />
              <span>{entry.label}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="panelHeader">Actors</div>
        <div className="navList">
          {actors.map((actor) => (
            <div className="actorBlock" key={actor.id}>
              <div className="actorHeader">
                <FaPerson />
                <span>{actor.label}</span>
              </div>
              <div className="actorEntries">
                {actions
                  .filter((action) => action.actorId === actor.id)
                  .map((action) => (
                    <button
                      key={action.id}
                      className={`navItem ${focus.mode === 'action' && focus.actionId === action.id ? 'active' : ''}`}
                      onClick={() =>
                        selectFocus({ mode: 'action', actorId: actor.id, actionId: action.id })
                      }
                      type="button"
                      title="Open the selected action subgraph."
                    >
                      <FaWaveSquare />
                      <span>{action.label}</span>
                    </button>
                  ))}
                {valueInstances
                  .filter((entry) => entry.actorId === actor.id)
                  .map((entry) => (
                    <button
                      key={entry.id}
                      className={`navItem ${focus.mode === 'valueInstance' && focus.valueInstanceId === entry.id ? 'active' : ''}`}
                      onClick={() =>
                        selectFocus({
                          mode: 'valueInstance',
                          actorId: actor.id,
                          valueInstanceId: entry.id,
                        })
                      }
                      type="button"
                      title="Open the selected value instance and its local pipelines."
                    >
                      <FaDiamond />
                      <span>{entry.label}</span>
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}
