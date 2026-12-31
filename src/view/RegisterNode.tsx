import type { FormalNodeData } from "./types";
import { PortGlyph, PortHandles, nodeLayout, positionPorts, inputPortSide, outputPortSide } from "./nodeViewUtils";

/** RegisterNode for the shared graph view. */

export function RegisterNode({ data }: { data: FormalNodeData }) {
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
  const inputPorts = positionPorts(data, data.inputs, layout, inputPortSide);
  const outputPorts = positionPorts(data, data.outputs, layout, outputPortSide);

  return (
    <div className="compactNode capsuleNode registerNode">
      <svg
        aria-hidden="true"
        className="shapeSvg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
      >
        <rect
          className="registerShape"
          height={layout.height}
          rx={layout.radius}
          width={layout.width}
        />
        <text
          className="registerText"
          dominantBaseline="central"
          textAnchor="middle"
          x={centerX}
          y={centerY}
        >
          {String(data.current ?? "")}
        </text>
        {inputPorts.map((entry) => (
          <PortGlyph
            direction="input"
            key={entry.port.id}
            port={entry.port}
            x={entry.x}
            y={entry.y}
          />
        ))}
        {outputPorts.map((entry) => (
          <PortGlyph
            direction="output"
            key={entry.port.id}
            port={entry.port}
            x={entry.x}
            y={entry.y}
          />
        ))}
      </svg>
      <div className="externalLabel">{data.label}</div>
      <PortHandles entries={inputPorts} type="target" />
      <PortHandles entries={outputPorts} type="source" />
    </div>
  );
}
