import type { FormalNodeData } from "./types";
import {
  PortGlyph,
  centeredHandle,
  inputPortSide,
  nodeLayout,
  outputPortSide,
  positionPorts,
} from "./nodeViewUtils";
import { Handle } from "@xyflow/react";

/** displayValue for the shared graph view. */

function displayValue(value: FormalNodeData["current"]) {
  if (value === undefined) {
    return "";
  }

  if (value && typeof value === "object") {
    return "Object";
  }

  return String(value);
}

/** StateNode for the shared graph view. */

export function StateNode({ data }: { data: FormalNodeData }) {
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
  const inputPorts = positionPorts(data, data.inputs, layout, inputPortSide);
  const outputPorts = positionPorts(data, data.outputs, layout, outputPortSide);

  return (
    <div className="compactNode capsuleNode stateNode" title={data.label}>
      <svg
        aria-hidden="true"
        className="shapeSvg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
      >
        <rect
          className="stateShape"
          height={layout.height}
          rx={layout.height / 2}
          width={layout.width}
        />
        <text
          className="stateSubText"
          dominantBaseline="central"
          textAnchor="middle"
          x={centerX}
          y={centerY}
        >
          {displayValue(data.current)}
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
