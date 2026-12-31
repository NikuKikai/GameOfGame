import type { FormalNodeData } from "./types";
import { PortGlyph, PortHandles, nodeLayout, positionPorts, inputPortSide, outputPortSide } from "./nodeViewUtils";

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
    <div className="compactNode capsuleNode stateNode">
      <svg
        aria-hidden="true"
        className="shapeSvg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
      >
        <rect
          className="stateShape"
          height={layout.height}
          rx={layout.radius}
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
      <PortHandles entries={inputPorts} type="target" />
      <PortHandles entries={outputPorts} type="source" />
    </div>
  );
}
