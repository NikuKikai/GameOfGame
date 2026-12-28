import { Handle } from "@xyflow/react";
import type { FormalNodeData } from "./types";
import {
  PortGlyph,
  centeredHandle,
  inputPortSide,
  nodeLayout,
  outputPortSide,
  positionPorts,
} from "./nodeViewUtils";

/** RegisterNode for the shared graph view. */

export function RegisterNode({ data }: { data: FormalNodeData }) {
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
  const inputPorts = positionPorts(data, data.inputs, layout, inputPortSide);
  const outputPorts = positionPorts(data, data.outputs, layout, outputPortSide);

  return (
    <div className="compactNode capsuleNode registerNode" title={data.label}>
      <svg
        aria-hidden="true"
        className="shapeSvg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
      >
        <rect
          className="registerShape"
          height={layout.height}
          rx={layout.height / 2}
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
      {inputPorts.map((entry) => (
        <Handle
          className="hiddenHandle"
          title={entry.port.id}
          id={entry.port.id}
          key={entry.port.id}
          position={entry.handlePosition}
          style={centeredHandle(entry.x, entry.y)}
          type="target"
        />
      ))}
      {outputPorts.map((entry) => (
        <Handle
          className="hiddenHandle"
          title={entry.port.id}
          id={entry.port.id}
          key={entry.port.id}
          position={entry.handlePosition}
          style={centeredHandle(entry.x, entry.y)}
          type="source"
        />
      ))}
    </div>
  );
}
