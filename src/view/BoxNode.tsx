import { Handle } from "@xyflow/react";
import type { FormalNodeData } from "./types";
import {
  PortGlyph,
  centeredHandle,
  inputPortSide,
  modeSymbol,
  nodeLayout,
  outputPortSide,
  positionPorts,
} from "./nodeViewUtils";

/** BoxNode for the shared graph view. */

export function BoxNode({ data }: { data: FormalNodeData }) {
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
  const isInteractiveTrigger =
    data.kind === "trigger" && data.triggerType === "interactive";
  const isTruthTrigger =
    data.kind === "trigger" && data.triggerType === "truth";
  const symbol =
    data.kind === "effect"
      ? modeSymbol(data)
      : data.kind === "sequence"
        ? "↦"
        : "";
  const shapeClass = `${data.kind}Shape`;
  const textClass = `${data.kind}Text ${data.kind === "effect" ? "effectText-symbol" : ""}`;
  const inputPorts = positionPorts(data, data.inputs, layout, inputPortSide);
  const outputPorts = positionPorts(data, data.outputs, layout, outputPortSide);

  return (
    <div className={`compactNode boxNode ${data.kind}Node`} title={data.label}>
      <svg
        aria-hidden="true"
        className="shapeSvg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
      >
        {isInteractiveTrigger ? (
          <>
            <rect
              className="interactiveTriggerShape"
              height={layout.height}
              rx="10"
              width={layout.width}
              x="0"
              y="0"
            />
            <rect
              className="interactiveTriggerShape"
              height={layout.height - 12}
              rx="5"
              width={layout.width - 12}
              x="6"
              y="6"
            />
          </>
        ) : isTruthTrigger ? (
          <rect
            className="truthTriggerShape"
            height={layout.height}
            rx="10"
            width={layout.width}
            x="0"
            y="0"
          />
        ) : (
          <rect
            className={shapeClass}
            height={layout.height}
            rx="10"
            width={layout.width}
          />
        )}
        <text
          className={textClass}
          dominantBaseline="central"
          textAnchor="middle"
          x={centerX}
          y={centerY}
        >
          {symbol}
        </text>
        {isTruthTrigger ? (
          <polyline
            className="truthTriggerIcon"
            points="12,32 22,32 22,17 36,17"
          />
        ) : null}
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
