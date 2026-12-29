import { Handle } from "./Socket";
import { Position } from "@xyflow/react";
import type { FormalNodeData, OperatorType } from "./types";
import {
  PortGlyph,
  centeredHandle,
  nodeLayout,
  operatorX,
  portY,
} from "./nodeViewUtils";

/** operatorSymbol for the shared graph view. */

function operatorSymbol(operatorType?: OperatorType) {
  if (operatorType === "add") return "+";
  if (operatorType === "div") return "÷";
  if (operatorType === "multiply") {
    return "×";
  }
  if (operatorType === "subtract") {
    return "−";
  }
  if (operatorType === "lessOrEqual") {
    return "≤";
  }
  if (operatorType === "negate") {
    return "Neg";
  }

  return "";
}

/** OperatorNode for the shared graph view. */

export function OperatorNode({ data }: { data: FormalNodeData }) {
  const symbol = operatorSymbol(data.operatorType);
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
  const inputPorts = data.inputs.map((port, index) => {
    const y = portY(index, data.inputs.length, layout.height);

    return { port, x: operatorX(y, "left", layout.width), y };
  });
  const outputPorts = data.outputs.map((port) => ({
    port,
    x: operatorX(centerY, "right", layout.width),
    y: centerY,
  }));

  return (
    <div className="compactNode operatorNode" title={data.label}>
      <svg
        aria-hidden="true"
        className="shapeSvg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
      >
        <circle
          className="operatorShape"
          cx={centerX}
          cy={centerY}
          r={layout.width / 2 - 1}
        />
        <text
          className={`operatorText ${symbol.length > 1 ? "operatorText-small" : "operatorText-symbol"}`}
          dominantBaseline="central"
          textAnchor="middle"
          x={centerX}
          y={centerY}
        >
          {symbol}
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
      {inputPorts.map((entry) => (
        <Handle
          className="hiddenHandle"
          title={entry.port.id}
          id={entry.port.id}
          key={entry.port.id}
          position={Position.Left}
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
          position={Position.Right}
          style={centeredHandle(entry.x, entry.y)}
          type="source"
        />
      ))}
    </div>
  );
}
