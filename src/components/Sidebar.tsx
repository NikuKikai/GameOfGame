import { FaBolt, FaCircleDot, FaDiamond, FaEquals, FaGauge, FaRegSquare, FaTimeline } from 'react-icons/fa6';
import { useWorkbenchStore } from '../store/useWorkbenchStore';
import type { NodeKind } from '../types';

const icons: Record<NodeKind, JSX.Element> = {
  constant: <FaEquals />,
  effect: <FaDiamond />,
  operator: <FaCircleDot />,
  scope: <FaRegSquare />,
  sequence: <FaTimeline />,
  state: <FaGauge />,
  trigger: <FaBolt />,
};

export function Sidebar() {
  const graph = useWorkbenchStore((state) => state.graph);
  const selectedNodeId = useWorkbenchStore((state) => state.selectedNodeId);
  const selectNode = useWorkbenchStore((state) => state.selectNode);

  return (
    <aside className="sidebar">
      <section className="panel">
        <div className="panelHeader">Nodes</div>
        <div className="navList">
          {graph.nodes.map((node) => (
            <button
              className={`navItem ${selectedNodeId === node.id ? 'active' : ''}`}
              key={node.id}
              onClick={() => selectNode(node.id)}
              title={`Select ${node.label}.`}
              type="button"
            >
              {icons[node.kind]}
              <span>{node.label}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="panelHeader">Edges</div>
        <div className="legendList">
          <div className="legendRow"><span className="legendDot edge-value">v</span><span>value</span></div>
          <div className="legendRow"><span className="legendDot edge-trigger">t</span><span>trigger</span></div>
          <div className="legendRow"><span className="legendDot edge-effect">+</span><span>effect</span></div>
        </div>
      </section>
    </aside>
  );
}
