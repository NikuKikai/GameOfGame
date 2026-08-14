import type { FormalNodeData } from '../../types';
import { PORT_RADIUS, PortHandles, nodeLayout, portClass } from './nodeViewUtils';

export function StateNode({ data }: { data: FormalNodeData }) {
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;

  return (
    <div className="compactNode capsuleNode stateNode" title={data.label}>
      <svg aria-hidden="true" className="shapeSvg" viewBox={`0 0 ${layout.width} ${layout.height}`}>
        <rect className="stateShape" height={layout.height} rx={layout.height / 2} width={layout.width} />
        <text className="stateSubText" dominantBaseline="central" textAnchor="middle" x={centerX} y={centerY}>
          {String(data.current)}
        </text>
        {data.inputs.map((port) => (
          <circle className={portClass(port)} cx="0" cy={centerY} key={port} r={PORT_RADIUS} />
        ))}
        {data.outputs.map((port) => (
          <circle className={portClass(port)} cx={layout.width} cy={centerY} key={port} r={PORT_RADIUS} />
        ))}
      </svg>
      <div className="externalLabel">{data.label}</div>
      <PortHandles height={layout.height} inputs={data.inputs} outputs={data.outputs} width={layout.width} />
    </div>
  );
}
