import { useWorkbenchStore } from '../store/useWorkbenchStore';

export function Inspector() {
  const selectedNode = useWorkbenchStore((state) => state.selectedNode());
  const graph = useWorkbenchStore((state) => state.graph);
  const log = useWorkbenchStore((state) => state.log);
  const updateNodeLabel = useWorkbenchStore((state) => state.updateNodeLabel);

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
