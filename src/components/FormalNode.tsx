import { Handle, Position, useStore, type Node, type NodeProps } from '@xyflow/react';
import { useState } from 'react';
import { useWorkbenchStore } from '../store/useWorkbenchStore';
import type { FormalNodeData } from '../types';

type FormalFlowNode = Node<FormalNodeData, 'formalNode'>;

const GRID = 16;
const HANDLE_SIZE = 5;
const PORT_RADIUS = 2.5;
const MINI_SIZE = GRID * 3;
const STATE_WIDTH = GRID * 5;
const NODE_HEIGHT = GRID * 3;

type Layout = {
  width: number;
  height: number;
};

type PortSide = 'top' | 'right' | 'bottom' | 'left';

type PositionedPort = {
  handlePosition: Position;
  port: string;
  x: number;
  y: number;
};

type PortAlign = 'start' | 'center';

function nodeLayout(data: FormalNodeData): Layout {
  if (data.kind === 'state') {
    return { width: STATE_WIDTH, height: NODE_HEIGHT };
  }
  if (data.kind === 'trigger' && data.triggerType === 'timeline') {
    return { width: Math.max(3, (data.timelinePorts?.length ?? 1) + 2) * GRID, height: NODE_HEIGHT };
  }

  return { width: MINI_SIZE, height: MINI_SIZE };
}

function centeredHandle(x: number, y: number) {
  return {
    left: x - HANDLE_SIZE / 2,
    top: y - HANDLE_SIZE / 2,
  };
}

function operatorX(y: number, side: 'left' | 'right', size: number) {
  const radius = size / 2;
  const dy = y - radius;
  const dx = Math.sqrt(Math.max(0, radius ** 2 - dy ** 2));

  return side === 'left' ? radius - dx : radius + dx;
}

function portY(index: number, total: number, height: number) {
  if (total === 1) {
    return height / 2;
  }

  return GRID + index * GRID;
}

function portSideToHandlePosition(side: PortSide) {
  if (side === 'top') {
    return Position.Top;
  }
  if (side === 'right') {
    return Position.Right;
  }
  if (side === 'bottom') {
    return Position.Bottom;
  }

  return Position.Left;
}

function inputPortSide(data: FormalNodeData, port: string): PortSide {
  if (data.kind === 'effect' && port === 'trigger') {
    return 'top';
  }
  if (data.kind === 'trigger' && data.triggerType === 'timeline' && port === 'trigger') {
    return 'top';
  }

  return 'left';
}

function outputPortSide(data: FormalNodeData, port: string): PortSide {
  if (data.kind === 'trigger') {
    return 'bottom';
  }

  return 'right';
}

function coordinateOnSide(side: PortSide, index: number, count: number, layout: Layout, align: PortAlign) {
  const spacing = GRID;
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
  const offset = align === 'start' ? index * spacing : (index - (count - 1) / 2) * spacing;
  const startOffset = GRID * 1.5;

  if (side === 'top') {
    return { x: align === 'start' ? startOffset + offset : centerX + offset, y: 0 };
  }
  if (side === 'right') {
    return { x: layout.width, y: align === 'start' ? startOffset + offset : centerY + offset };
  }
  if (side === 'bottom') {
    return { x: align === 'start' ? startOffset + offset : centerX + offset, y: layout.height };
  }

  return { x: 0, y: align === 'start' ? startOffset + offset : centerY + offset };
}

function positionPorts(
  data: FormalNodeData,
  ports: string[],
  layout: Layout,
  sideResolver: (data: FormalNodeData, port: string) => PortSide,
  alignResolver: (data: FormalNodeData, side: PortSide) => PortAlign = () => 'center',
): PositionedPort[] {
  const sideCounts = ports.reduce<Record<PortSide, number>>(
    (counts, port) => {
      counts[sideResolver(data, port)] += 1;
      return counts;
    },
    { top: 0, right: 0, bottom: 0, left: 0 },
  );
  const sideIndexes: Record<PortSide, number> = { top: 0, right: 0, bottom: 0, left: 0 };

  return ports.map((port) => {
    const side = sideResolver(data, port);
    const index = sideIndexes[side];
    sideIndexes[side] += 1;
    const position = coordinateOnSide(side, index, sideCounts[side], layout, alignResolver(data, side));

    return {
      handlePosition: portSideToHandlePosition(side),
      port,
      ...position,
    };
  });
}

function inputPortAlign(data: FormalNodeData, side: PortSide): PortAlign {
  if (data.kind === 'trigger' && data.triggerType === 'timeline' && side === 'top') {
    return 'start';
  }

  return 'center';
}

function PortHandles(props: {
  inputs: string[];
  outputs: string[];
  width: number;
  height: number;
}) {
  const inputYValue = props.height / 2;
  const outputYValue = props.height / 2;

  return (
    <>
      {props.inputs.map((port) => (
        <Handle
          className="hiddenHandle"
          id={port}
          key={port}
          position={Position.Left}
          style={centeredHandle(0, inputYValue)}
          type="target"
        />
      ))}
      {props.outputs.map((port) => (
        <Handle
          className="hiddenHandle"
          id={port}
          key={port}
          position={Position.Right}
          style={centeredHandle(props.width, outputYValue)}
          type="source"
        />
      ))}
    </>
  );
}

function modeSymbol(data: FormalNodeData) {
  return data.params.find((param) => param.id === 'mode')?.value ?? '+';
}

function portClass(port: string) {
  if (port === 'value' || port === 'a' || port === 'b') {
    return 'nodePort nodePort-value';
  }
  if (port === 'trigger') {
    return 'nodePort nodePort-trigger';
  }
  if (port.startsWith('out') || port === 'hit') {
    return 'nodePort nodePort-trigger';
  }
  if (port === 'effect') {
    return 'nodePort nodePort-effect';
  }

  return 'nodePort';
}

export function FormalNode({ data }: NodeProps<FormalFlowNode>) {
  const resizeTimelinePorts = useWorkbenchStore((state) => state.resizeTimelinePorts);
  const zoom = useStore((state) => state.transform[2]);
  const [previewPortCount, setPreviewPortCount] = useState<number | null>(null);
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;

  if (data.kind === 'state') {
    return (
      <div className="compactNode capsuleNode stateNode" title={data.label}>
        <svg aria-hidden="true" className="shapeSvg" viewBox={`0 0 ${layout.width} ${layout.height}`}>
          <rect className="stateShape" height={layout.height} rx={layout.height / 2} width={layout.width} />
          <text className="stateSubText" dominantBaseline="central" textAnchor="middle" x={centerX} y={centerY}>
            {String(data.current)}
          </text>
          {data.inputs.map((port) => (
            <circle className={portClass(port)} cx="0" cy={centerY} key={port} r={PORT_RADIUS} />
          ))}
          {data.outputs.map((port) => (
            <circle className={portClass(port)} cx={layout.width} cy={centerY} key={port} r={PORT_RADIUS} />
          ))}
        </svg>
        <div className="externalLabel">{data.label}</div>
        <PortHandles height={layout.height} inputs={data.inputs} outputs={data.outputs} width={layout.width} />
      </div>
    );
  }

  if (data.kind === 'constant') {
    return (
      <div className="compactNode constantNode" title={data.label}>
        <svg aria-hidden="true" className="shapeSvg" viewBox={`0 0 ${layout.width} ${layout.height}`}>
          <rect className="constantShape" height={layout.height} rx={layout.height / 2} width={layout.width} />
          <text className="constantText" dominantBaseline="central" textAnchor="middle" x={centerX} y={centerY}>
            {data.displayValue ?? ''}
          </text>
          {data.outputs.map((port) => (
            <circle className={portClass(port)} cx={layout.width} cy={centerY} key={port} r={PORT_RADIUS} />
          ))}
        </svg>
        <div className="externalLabel">{data.label}</div>
        <PortHandles height={layout.height} inputs={data.inputs} outputs={data.outputs} width={layout.width} />
      </div>
    );
  }

  if (data.kind === 'operator') {
    const inputPorts = data.inputs.map((port, index) => {
      const y = portY(index, data.inputs.length, layout.height);

      return { port, x: operatorX(y, 'left', layout.width), y };
    });
    const outputPorts = data.outputs.map((port) => ({
      port,
      x: operatorX(centerY, 'right', layout.width),
      y: centerY,
    }));

    return (
      <div className="compactNode operatorNode" title={data.label}>
        <svg aria-hidden="true" className="shapeSvg" viewBox={`0 0 ${layout.width} ${layout.height}`}>
          <circle className="operatorShape" cx={centerX} cy={centerY} r={layout.width / 2 - 1} />
          <text className="operatorText" dominantBaseline="central" textAnchor="middle" x={centerX} y={centerY}>
            {data.label}
          </text>
          {inputPorts.map((entry) => (
            <circle className={portClass(entry.port)} cx={entry.x} cy={entry.y} key={entry.port} r={PORT_RADIUS} />
          ))}
          {outputPorts.map((entry) => (
            <circle className={portClass(entry.port)} cx={entry.x} cy={entry.y} key={entry.port} r={PORT_RADIUS} />
          ))}
        </svg>
        {inputPorts.map((entry) => (
          <Handle
            className="hiddenHandle"
            id={entry.port}
            key={entry.port}
            position={Position.Left}
            style={centeredHandle(entry.x, entry.y)}
            type="target"
          />
        ))}
        {outputPorts.map((entry) => (
          <Handle
            className="hiddenHandle"
            id={entry.port}
            key={entry.port}
            position={Position.Right}
            style={centeredHandle(entry.x, entry.y)}
            type="source"
          />
        ))}
      </div>
    );
  }

  if (data.kind === 'trigger' && data.triggerType === 'timeline') {
    const ports = data.timelinePorts ?? [];
    const renderedPortCount = previewPortCount ?? ports.length;
    const previewWidth = Math.max(3, renderedPortCount + 2) * GRID;
    const timelineLayout = { width: previewWidth, height: layout.height };
    const timelineCenterY = timelineLayout.height / 2;
    const renderedPorts = ports.slice(0, renderedPortCount);
    const previewOnlyCount = Math.max(0, renderedPortCount - renderedPorts.length);
    const timelineInputPorts = positionPorts(data, data.inputs, timelineLayout, inputPortSide, inputPortAlign);
    const railY = GRID * 2;

    function startTimelineResize(event: React.PointerEvent<HTMLDivElement>) {
      event.preventDefault();
      event.stopPropagation();

      const startX = event.clientX;
      const startCount = Math.max(1, ports.length);

      function handleMove(moveEvent: PointerEvent) {
        const canvasDeltaX = (moveEvent.clientX - startX) / zoom;
        const deltaSlots = Math.round(canvasDeltaX / GRID);
        setPreviewPortCount(Math.max(1, startCount + deltaSlots));
      }

      function handleUp() {
        setPreviewPortCount((count) => {
          if (count !== null) {
            resizeTimelinePorts(data.nodeId, count);
          }

          return null;
        });
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
      }

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    }

    return (
      <div className="compactNode timelineNode" style={{ width: timelineLayout.width }} title={data.label}>
        <svg aria-hidden="true" className="shapeSvg" viewBox={`0 0 ${timelineLayout.width} ${timelineLayout.height}`}>
          <rect className="timelineTriggerShape" height={timelineLayout.height} rx="10" width={timelineLayout.width} x="0" y="0" />
          <line className="timelineRail" x1={GRID} x2={timelineLayout.width - GRID} y1={railY} y2={railY} />
          {timelineInputPorts.map((entry) => (
            <circle className={portClass(entry.port)} cx={entry.x} cy={entry.y} key={entry.port} r={PORT_RADIUS} />
          ))}
          {renderedPorts.map((port, index) => {
            const x = GRID * 1.5 + index * GRID;

            return (
              <g key={port.id}>
                <text className="timelineTickText" dominantBaseline="central" textAnchor="middle" x={x} y="13">
                  {port.tick}
                </text>
                <line className="timelineTick" x1={x} x2={x} y1={railY - 4} y2={railY + 4} />
                <circle className={portClass(port.port)} cx={x} cy={timelineLayout.height} r={PORT_RADIUS} />
              </g>
            );
          })}
          {previewPortCount !== null && Array.from({ length: previewOnlyCount }).map((_, index) => {
            const x = GRID * 1.5 + (renderedPorts.length + index) * GRID;

            return (
              <g className="timelinePreviewPort" key={`preview-${index}`}>
                <line className="timelineTick" x1={x} x2={x} y1={railY - 4} y2={railY + 4} />
                <circle className="nodePort nodePort-trigger" cx={x} cy={timelineLayout.height} r={PORT_RADIUS} />
              </g>
            );
          })}
        </svg>
        <div className="externalLabel">{data.label}</div>
        {timelineInputPorts.map((entry) => (
          <Handle
            className="hiddenHandle"
            id={entry.port}
            key={entry.port}
            position={entry.handlePosition}
            style={centeredHandle(entry.x, entry.y)}
            type="target"
          />
        ))}
        {renderedPorts.map((port, index) => (
          <Handle
            className="hiddenHandle"
            id={port.port}
            key={port.id}
            position={Position.Bottom}
            style={centeredHandle(GRID * 1.5 + index * GRID, timelineLayout.height)}
            type="source"
          />
        ))}
        <div
          className="nodrag timelineResizeHandle"
          onPointerDown={startTimelineResize}
          title="Drag to add or remove timeline ports."
        />
      </div>
    );
  }

  const isInteractiveTrigger = data.kind === 'trigger' && data.triggerType === 'interactive';
  const isTruthTrigger = data.kind === 'trigger' && data.triggerType === 'truth';
  const symbol = data.kind === 'effect' ? modeSymbol(data) : data.kind === 'sequence' ? '↦' : '';
  const shapeClass = `${data.kind}Shape`;
  const textClass = `${data.kind}Text`;
  const inputPorts = positionPorts(data, data.inputs, layout, inputPortSide);
  const outputPorts = positionPorts(data, data.outputs, layout, outputPortSide);

  return (
    <div className={`compactNode boxNode ${data.kind}Node`} title={data.label}>
      <svg aria-hidden="true" className="shapeSvg" viewBox={`0 0 ${layout.width} ${layout.height}`}>
        {isInteractiveTrigger ? (
          <>
            <rect className="interactiveTriggerShape" height={layout.height} rx="10" width={layout.width} x="0" y="0" />
            <rect className="interactiveTriggerShape" height={layout.height - 12} rx="5" width={layout.width - 12} x="6" y="6" />
          </>
        ) : isTruthTrigger ? (
          <rect className="truthTriggerShape" height={layout.height} rx="10" width={layout.width} x="0" y="0" />
        ) : (
          <rect className={shapeClass} height={layout.height} rx="10" width={layout.width} />
        )}
        <text className={textClass} dominantBaseline="central" textAnchor="middle" x={centerX} y={centerY}>
          {symbol}
        </text>
        {isTruthTrigger ? (
          <polyline className="truthTriggerIcon" points="12,32 22,32 22,17 36,17" />
        ) : null}
        {inputPorts.map((entry) => (
          <circle className={portClass(entry.port)} cx={entry.x} cy={entry.y} key={entry.port} r={PORT_RADIUS} />
        ))}
        {outputPorts.map((entry) => (
          <circle className={portClass(entry.port)} cx={entry.x} cy={entry.y} key={entry.port} r={PORT_RADIUS} />
        ))}
      </svg>
      <div className="externalLabel">{data.label}</div>
      {inputPorts.map((entry) => (
        <Handle
          className="hiddenHandle"
          id={entry.port}
          key={entry.port}
          position={entry.handlePosition}
          style={centeredHandle(entry.x, entry.y)}
          type="target"
        />
      ))}
      {outputPorts.map((entry) => (
        <Handle
          className="hiddenHandle"
          id={entry.port}
          key={entry.port}
          position={entry.handlePosition}
          style={centeredHandle(entry.x, entry.y)}
          type="source"
        />
      ))}
    </div>
  );
}
