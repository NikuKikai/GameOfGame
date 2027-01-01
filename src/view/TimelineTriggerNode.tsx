import {t} from "../i18n";
import { boundary } from "./geometry";
import { Handle } from "./Socket";
import { Position, useStore } from "@xyflow/react";
import { useState } from "react";

import type { FormalNodeData } from "./types";
import {
  GRID,
  PortGlyph,
  centeredHandle,
  inputPortAlign,
  inputPortSide,
  nodeLayout,
  positionPorts,
} from "./nodeViewUtils";

/** TimelineTriggerNode for the shared graph view. */

export function TimelineTriggerNode({ data }: { data: FormalNodeData }) {
  const resizeTimelinePorts = data.resize;
  const zoom = useStore((state) => state.transform[2]);
  const [previewPortCount, setPreviewPortCount] = useState<number | null>(null);
  const layout = nodeLayout(data);
  const ports = data.timelinePorts ?? [];
  const renderedPortCount = previewPortCount ?? ports.length;
  const timelineLayout = {
    ...layout,
    width: Math.max(3, renderedPortCount + 2) * GRID,
    height: layout.height,
  };
  const renderedPorts = ports.slice(0, renderedPortCount);
  const previewOnlyCount = Math.max(
    0,
    renderedPortCount - renderedPorts.length,
  );
  const timelineInputPorts = positionPorts(
    data,
    data.inputs,
    timelineLayout,
    inputPortSide,
    inputPortAlign,
  );
  const outputPortById = new Map(data.outputs.map((port) => [port.id, port]));
  const railY = GRID * 2;

  /** startTimelineResize for the shared graph view. */

  function startTimelineResize(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const startCount = Math.max(1, ports.length);

    /** handleMove for the shared graph view. */

    function handleMove(moveEvent: PointerEvent) {
      const canvasDeltaX = (moveEvent.clientX - startX) / zoom;
      const deltaSlots = Math.round(canvasDeltaX / GRID);
      setPreviewPortCount(Math.max(4, startCount + deltaSlots));
    }

    /** handleUp for the shared graph view. */

    function handleUp(up: PointerEvent) {
      const count = Math.max(
        4,
        startCount + Math.round((up.clientX - startX) / GRID),
      );
      if (count !== startCount) resizeTimelinePorts(data.nodeId, count);
      setPreviewPortCount(null);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    }

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  }

  return (
    <div
      className="compactNode timelineNode"
      style={{ width: timelineLayout.width }}
    >
      <svg
        aria-hidden="true"
        className="shapeSvg"
        viewBox={`0 0 ${timelineLayout.width} ${timelineLayout.height}`}
      >
        <rect
          className="timelineTriggerShape"
          height={timelineLayout.height}
          rx={layout.radius}
          width={timelineLayout.width}
          x="0"
          y="0"
        />
        <line
          className="timelineRail"
          x1={GRID}
          x2={timelineLayout.width - GRID}
          y1={railY}
          y2={railY}
        />
        {timelineInputPorts.map((entry) => (
          <PortGlyph
            direction="input"
            key={entry.port.id}
            port={entry.port}
            x={entry.x}
            y={entry.y}
          />
        ))}
        {renderedPorts.map((port, index) => {
          const x = GRID * 1.5 + index * GRID;

          return (
            <g key={port.id}>
              <text
                className="timelineTickText"
                dominantBaseline="central"
                textAnchor="middle"
                x={x}
                y="13"
              >
                {port.tick}
              </text>
              <line
                className="timelineTick"
                x1={x}
                x2={x}
                y1={railY - 4}
                y2={railY + 4}
              />
              <PortGlyph
                direction="output"
                port={
                  outputPortById.get(port.port) ?? {
                    id: port.port,
                    kind: "trigger",
                  }
                }
                {...boundary(timelineLayout, "bottom", x)}
              />
            </g>
          );
        })}
        {previewPortCount !== null &&
          Array.from({ length: previewOnlyCount }).map((_, index) => {
            const x = GRID * 1.5 + (renderedPorts.length + index) * GRID;

            return (
              <g className="timelinePreviewPort" key={`preview-${index}`}>
                <line
                  className="timelineTick"
                  x1={x}
                  x2={x}
                  y1={railY - 4}
                  y2={railY + 4}
                />
                <PortGlyph
                  direction="output"
                  port={{ id: `preview-${index}`, kind: "trigger" }}
                  {...boundary(timelineLayout, "bottom", x)}
                />
              </g>
            );
          })}
      </svg>
      <div className="externalLabel">{data.label}</div>
      {timelineInputPorts.map((entry) => (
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
      {renderedPorts.map((port, index) => (
        <Handle
          className="hiddenHandle"
          title={port.port}
          id={port.port}
          key={port.id}
          position={Position.Bottom}
          style={centeredHandle(
            GRID * 1.5 + index * GRID,
            boundary(timelineLayout, "bottom", GRID * 1.5 + index * GRID).y,
          )}
          type="source"
        />
      ))}
      <div
        className="nodrag timelineResizeHandle"
        onPointerDown={startTimelineResize}
        data-tip={t("拖动调整时间轴端口数量")}
      />
    </div>
  );
}
