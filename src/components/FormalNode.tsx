import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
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

function nodeLayout(data: FormalNodeData): Layout {
  if (data.kind === 'state') {
    return { width: STATE_WIDTH, height: NODE_HEIGHT };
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
  if (port === 'effect') {
    return 'nodePort nodePort-effect';
  }

  return 'nodePort';
}

export function FormalNode({ data }: NodeProps<FormalFlowNode>) {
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

  const isInteractiveTrigger = data.kind === 'trigger' && data.triggerType === 'interactive';
  const isTruthTrigger = data.kind === 'trigger' && data.triggerType === 'truth';
  const symbol = data.kind === 'effect' ? modeSymbol(data) : data.kind === 'sequence' ? '↦' : '';
  const shapeClass = `${data.kind}Shape`;
  const textClass = `${data.kind}Text`;

  return (
    <div className={`compactNode boxNode ${data.kind}Node`} title={data.label}>
      <svg aria-hidden="true" className="shapeSvg" viewBox={`0 0 ${layout.width} ${layout.height}`}>
        {isInteractiveTrigger ? (
          <>
            <rect className="interactiveTriggerShape" height={layout.height - 8} rx="7" width={layout.width - 8} x="4" y="4" />
            <rect className="interactiveTriggerShape" height={layout.height - 18} rx="4" width={layout.width - 18} x="9" y="9" />
          </>
        ) : isTruthTrigger ? (
          <rect className="truthTriggerShape" height={layout.height - 8} rx="7" width={layout.width - 8} x="4" y="4" />
        ) : (
          <rect className={shapeClass} height={layout.height} rx="10" width={layout.width} />
        )}
        <text className={textClass} dominantBaseline="central" textAnchor="middle" x={centerX} y={centerY}>
          {symbol}
        </text>
        {isTruthTrigger ? (
          <polyline className="truthTriggerIcon" points="12,32 22,32 22,17 36,17" />
        ) : null}
        {data.inputs.map((port, index) => (
          <circle className={portClass(port)} cx="0" cy={portY(index, data.inputs.length, layout.height)} key={port} r={PORT_RADIUS} />
        ))}
        {data.outputs.map((port, index) => (
          <circle className={portClass(port)} cx={layout.width} cy={portY(index, data.outputs.length, layout.height)} key={port} r={PORT_RADIUS} />
        ))}
      </svg>
      <div className="externalLabel">{data.label}</div>
      {data.inputs.map((port, index) => (
        <Handle
          className="hiddenHandle"
          id={port}
          key={port}
          position={Position.Left}
          style={centeredHandle(0, portY(index, data.inputs.length, layout.height))}
          type="target"
        />
      ))}
      {data.outputs.map((port, index) => (
        <Handle
          className="hiddenHandle"
          id={port}
          key={port}
          position={Position.Right}
          style={centeredHandle(layout.width, portY(index, data.outputs.length, layout.height))}
          type="source"
        />
      ))}
    </div>
  );
}
