import { useWorkbenchStore } from '../store/useWorkbenchStore';

export function Inspector() {
  const selectedNode = useWorkbenchStore((state) => state.selectedNode());
  const graph = useWorkbenchStore((state) => state.graph);
  const log = useWorkbenchStore((state) => state.log);
  const updateNodeLabel = useWorkbenchStore((state) => state.updateNodeLabel);
  const updateTimelinePort = useWorkbenchStore((state) => state.updateTimelinePort);

  if (!selectedNode) {
    return null;
  }

  const incoming = graph.edges.filter((edge) => edge.target === selectedNode.id);
  const outgoing = graph.edges.filter((edge) => edge.source === selectedNode.id);

  return (
    <aside className="inspector">
      <section className="panel">
        <div className="detailList">
          <label className="inspectorField">
            <span>label</span>
            <input
              className="inspectorInput"
              onChange={(event) => updateNodeLabel(selectedNode.id, event.target.value)}
              title="Edit node label."
              value={selectedNode.label}
            />
          </label>
          <div className="detailRow">kind: {selectedNode.kind}</div>
          {selectedNode.operatorType ? (
            <div className="detailRow">operator: {selectedNode.operatorType}</div>
          ) : null}
          {selectedNode.triggerType ? (
            <div className="detailRow">trigger: {selectedNode.triggerType}</div>
          ) : null}
          {typeof selectedNode.current !== 'undefined' ? (
            <div className="detailRow">current: {String(selectedNode.current)}</div>
          ) : null}
          {selectedNode.params
            .filter((param) => param.id !== 'x' && param.id !== 'y')
            .map((param) => (
              <div className="detailRow" key={param.id}>
                {param.label}: {param.value}
              </div>
            ))}
        </div>
      </section>
      {selectedNode.triggerType === 'timeline' ? (
        <section className="panel">
          <div className="panelHeader">Timeline</div>
          <div className="timelineList">
            {(selectedNode.timelinePorts ?? []).map((port, index) => (
              <div className="timelineEditorRow" key={port.id}>
                <span className="timelineIndex">{index}</span>
                <input
                  className="timelineInput"
                  onChange={(event) =>
                    updateTimelinePort(selectedNode.id, port.id, {
                      label: event.target.value,
                      port: event.target.value,
                    })
                  }
                  title="Edit timeline port label."
                  value={port.label}
                />
                <input
                  className="timelineTickInput"
                  onChange={(event) =>
                    updateTimelinePort(selectedNode.id, port.id, {
                      tick: Number(event.target.value),
                    })
                  }
                  title="Edit timeline tick. Ticks must be monotonic."
                  type="number"
                  value={port.tick}
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <section className="panel">
        <div className="panelHeader">Links</div>
        <div className="detailList">
          {incoming.map((edge) => (
            <div className="detailRow" key={edge.id}>
              in {edge.kind}: {edge.source}
            </div>
          ))}
          {outgoing.map((edge) => (
            <div className="detailRow" key={edge.id}>
              out {edge.kind}: {edge.target}
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="panelHeader">Log</div>
        <div className="detailList">
          {log.map((entry) => (
            <div className="detailRow" key={entry.id}>
              {entry.label}
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}
