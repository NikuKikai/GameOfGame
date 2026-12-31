import {comparisons} from "../model";
import type { FormalNodeData, OperatorType } from "./types";
import { PortGlyph, PortHandles, nodeLayout, positionPorts, inputPortSide, outputPortSide } from "./nodeViewUtils";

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
  if (operatorType && operatorType in comparisons) return comparisons[operatorType as keyof typeof comparisons];
  if (operatorType === "negate") {
    return "Neg";
  }

  return "";
}

/** OperatorNode for the shared graph view. */

export function OperatorNode({ data }: { data: FormalNodeData }) {
  const symbol = operatorSymbol(data.operatorType) + data.displayValue;
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
  const inputPorts = positionPorts(data, data.inputs, layout, inputPortSide);
  const outputPorts = positionPorts(data, data.outputs, layout, outputPortSide);
  return (
    <div className="compactNode operatorNode">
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
          style={symbol.length > 1 ? { fontSize: Math.min(14, 43 / symbol.length) } : undefined}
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
      <PortHandles entries={inputPorts} type="target" />
      <PortHandles entries={outputPorts} type="source" />
    </div>
  );
}
