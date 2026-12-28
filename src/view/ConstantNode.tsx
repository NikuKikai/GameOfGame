import type { FormalNodeData } from "./types";
import { PortGlyph, PortHandles, nodeLayout } from "./nodeViewUtils";

/** ConstantNode for the shared graph view. */

export function ConstantNode({ data }: { data: FormalNodeData }) {
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;

  return (
    <div className="compactNode constantNode" title={data.label}>
      <svg
        aria-hidden="true"
        className="shapeSvg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
      >
        <rect
          className="constantShape"
          height={layout.height}
          rx={layout.height / 2}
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
        {data.outputs.map((port) => (
          <PortGlyph
            direction="output"
            key={port.id}
            port={port}
            x={layout.width}
            y={centerY}
          />
        ))}
      </svg>
      <div className="externalLabel">{data.label}</div>
      <PortHandles
        height={layout.height}
        inputs={data.inputs}
        outputs={data.outputs}
        width={layout.width}
      />
    </div>
  );
}
