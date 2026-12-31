import type { FormalNodeData } from "./types";
import { PortGlyph, PortHandles, nodeLayout, positionPorts, inputPortSide, outputPortSide } from "./nodeViewUtils";

/** ConstantNode for the shared graph view. */

export function ConstantNode({ data }: { data: FormalNodeData }) {
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
  const inputPorts = positionPorts(data, data.inputs, layout, inputPortSide);
  const outputPorts = positionPorts(data, data.outputs, layout, outputPortSide);

  return (
    <div className="compactNode constantNode">
      <svg
        aria-hidden="true"
        className="shapeSvg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
      >
        <rect
          className="constantShape"
          height={layout.height}
          rx={layout.radius}
          width={layout.width}
        />
        <text
          className="constantText"
          dominantBaseline="central"
          textAnchor="middle"
          x={centerX}
          y={centerY}
        >
          {data.displayValue ?? ""}
        </text>
        {outputPorts.map(({port, x, y}) => (
          <PortGlyph
            direction="output"
            key={port.id}
            port={port}
            x={x}
            y={y}
          />
        ))}
      </svg>
      <div className="externalLabel">{data.label}</div>
      <PortHandles entries={inputPorts} type="target" />
      <PortHandles entries={outputPorts} type="source" />
    </div>
  );
}
