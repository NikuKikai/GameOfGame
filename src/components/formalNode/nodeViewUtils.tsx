import { Handle, Position } from '@xyflow/react';
import type { FormalNodeData, NodePort, PortKind } from '../../types';

export const GRID = 16;
export const HANDLE_SIZE = 5;
export const PORT_RADIUS = 2.5;
export const MINI_SIZE = GRID * 3;
export const STATE_WIDTH = GRID * 5;
export const NODE_HEIGHT = GRID * 3;

export type Layout = {
  width: number;
  height: number;
};

export type PortSide = 'top' | 'right' | 'bottom' | 'left';
export type PortAlign = 'start' | 'center';

export type PositionedPort = {
  handlePosition: Position;
  port: NodePort;
  x: number;
  y: number;
};

export function portId(port: NodePort) {
  return port.id;
}

export function nodeLayout(data: FormalNodeData): Layout {
  if (data.kind === 'scope') {
    return {
      width: Number(data.params.find((param) => param.id === 'width')?.value ?? 320),
      height: Number(data.params.find((param) => param.id === 'height')?.value ?? 224),
    };
  }

  if (data.kind === 'state' || data.kind === 'register') {
    return { width: STATE_WIDTH, height: NODE_HEIGHT };
  }
  if (data.kind === 'trigger' && data.triggerType === 'timeline') {
    return { width: Math.max(3, (data.timelinePorts?.length ?? 1) + 2) * GRID, height: NODE_HEIGHT };
  }

  return { width: MINI_SIZE, height: MINI_SIZE };
}

export function centeredHandle(x: number, y: number) {
  return {
    left: x - HANDLE_SIZE / 2,
    top: y - HANDLE_SIZE / 2,
  };
}

export function operatorX(y: number, side: 'left' | 'right', size: number) {
  const radius = size / 2;
  const dy = y - radius;
  const dx = Math.sqrt(Math.max(0, radius ** 2 - dy ** 2));

  return side === 'left' ? radius - dx : radius + dx;
}

export function portY(index: number, total: number, height: number) {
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

export function inputPortSide(data: FormalNodeData, port: NodePort): PortSide {
  if (data.kind === 'state' && port.id === 'owner') {
    return 'top';
  }
  if (data.kind === 'register' && port.id === 'trigger') {
    return 'top';
  }
  if (data.kind === 'effect' && port.id === 'trigger') {
    return 'top';
  }
  if (data.kind === 'trigger' && data.triggerType === 'timeline' && port.id === 'trigger') {
    return 'top';
  }

  return 'left';
}

export function outputPortSide(data: FormalNodeData): PortSide {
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

export function positionPorts(
  data: FormalNodeData,
  ports: NodePort[],
  layout: Layout,
  sideResolver: (data: FormalNodeData, port: NodePort) => PortSide,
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

export function inputPortAlign(data: FormalNodeData, side: PortSide): PortAlign {
  if (data.kind === 'trigger' && data.triggerType === 'timeline' && side === 'top') {
    return 'start';
  }

  return 'center';
}

export function modeSymbol(data: FormalNodeData) {
  return data.params.find((param) => param.id === 'mode')?.value ?? '+';
}

export function portClass(kind: PortKind) {
  const classes = ['nodePort'];

  if (kind === 'value') {
    classes.push('nodePort-value');
  } else if (kind === 'trigger') {
    classes.push('nodePort-trigger');
  } else if (kind === 'effect') {
    classes.push('nodePort-effect');
  }

  return classes.join(' ');
}

function canConnectMultiple(direction: 'input' | 'output', kind: PortKind) {
  if (direction === 'output') {
    return true;
  }

  return kind === 'trigger' || kind === 'effect';
}

export function PortGlyph(props: {
  direction: 'input' | 'output';
  port: NodePort;
  x: number;
  y: number;
}) {
  const className = [
    portClass(props.port.kind),
    props.direction === 'input' ? 'nodePort-input' : '',
    canConnectMultiple(props.direction, props.port.kind) ? 'nodePort-multi' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (canConnectMultiple(props.direction, props.port.kind)) {
    const size = PORT_RADIUS * 2;

    return (
      <rect
        className={className}
        height={size}
        width={size}
        x={props.x - size / 2}
        y={props.y - size / 2}
      />
    );
  }

  return <circle className={className} cx={props.x} cy={props.y} r={PORT_RADIUS} />;
}

export function PortHandles(props: {
  inputs: NodePort[];
  outputs: NodePort[];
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
          id={port.id}
          key={port.id}
          position={Position.Left}
          style={centeredHandle(0, inputYValue)}
          type="target"
        />
      ))}
      {props.outputs.map((port) => (
        <Handle
          className="hiddenHandle"
          id={port.id}
          key={port.id}
          position={Position.Right}
          style={centeredHandle(props.width, outputYValue)}
          type="source"
        />
      ))}
    </>
  );
}
