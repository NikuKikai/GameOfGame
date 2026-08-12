import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { useWorkbenchStore } from '../store/useWorkbenchStore';
import type { FormalNodeData } from '../types';

type FormalFlowNode = Node<FormalNodeData, 'formalNode'>;
const OPERATOR_SIZE = 48;
const OPERATOR_RADIUS = OPERATOR_SIZE / 2;
const OPERATOR_HANDLE_SIZE = 6;
const NODE_HANDLE_SIZE = 6;

function getOperatorHandleX(y: number, side: 'left' | 'right') {
  const dy = y - OPERATOR_RADIUS;
  const circleX = Math.sqrt(Math.max(0, OPERATOR_RADIUS ** 2 - dy ** 2));
  const centerX = side === 'left' ? OPERATOR_RADIUS - circleX : OPERATOR_RADIUS + circleX;

  return centerX;
}

function getOperatorHandleStyle(y: number, side: 'left' | 'right') {
  return {
    left: getOperatorHandleX(y, side) - OPERATOR_HANDLE_SIZE / 2,
    top: y - OPERATOR_HANDLE_SIZE / 2,
  };
}

function getCenteredHandleStyle(x: number, y: number) {
  return {
    left: x - NODE_HANDLE_SIZE / 2,
    top: y - NODE_HANDLE_SIZE / 2,
  };
}

export function FormalNode({ data }: NodeProps<FormalFlowNode>) {
  const updateNodeParameter = useWorkbenchStore((state) => state.updateNodeParameter);

  if (data.kind === 'type') {
    return (
      <div className="typeNode">
        <svg aria-hidden="true" className="shapeSvg" viewBox="0 0 176 48">
          <rect className="typeShape" height="48" rx="24" width="176" x="0" y="0" />
          <text className="typeText" dominantBaseline="central" textAnchor="middle" x="88" y="24">
            {data.label}
          </text>
          {data.inputs.map((port) => (
            <circle className="typePort" cx="0" cy="24" key={`v-${port}`} r="3" />
          ))}
          {data.outputs.map((port) => (
            <circle className="typePort" cx="176" cy="24" key={`v-${port}`} r="3" />
          ))}
        </svg>
        {data.inputs.map((port) => (
          <Handle
            className="typeHandle typeInputHandle"
            id={port}
            key={port}
            position={Position.Left}
            style={getCenteredHandleStyle(0, 24)}
            type="target"
          />
        ))}
        {data.outputs.map((port) => (
          <Handle
            className="typeHandle typeOutputHandle"
            id={port}
            key={port}
            position={Position.Right}
            style={getCenteredHandleStyle(176, 24)}
            type="source"
          />
        ))}
      </div>
    );
  }

  if (data.kind === 'read') {
    return (
      <div className="readNode">
        <svg aria-hidden="true" className="shapeSvg" viewBox="0 0 176 48">
          <rect className="readShape" height="48" rx="24" width="176" x="0" y="0" />
          <text className="readText" dominantBaseline="central" textAnchor="middle" x="88" y="24">
            {data.label}
          </text>
          {data.inputs.map((port) => (
            <circle className="readPort" cx="0" cy="24" key={`v-${port}`} r="3" />
          ))}
          {data.outputs.map((port) => (
            <circle className="readPort" cx="176" cy="24" key={`v-${port}`} r="3" />
          ))}
        </svg>
        {data.inputs.map((port) => (
          <Handle
            className="readHandle readInputHandle"
            id={port}
            key={port}
            position={Position.Left}
            style={getCenteredHandleStyle(0, 24)}
            type="target"
          />
        ))}
        {data.outputs.map((port) => (
          <Handle
            className="readHandle readOutputHandle"
            id={port}
            key={port}
            position={Position.Right}
            style={getCenteredHandleStyle(176, 24)}
            type="source"
          />
        ))}
      </div>
    );
  }

  if (data.kind === 'subgraph') {
    return (
      <div className="subgraphNode">
        <svg aria-hidden="true" className="shapeSvg" viewBox="0 0 208 48">
          <rect className="subgraphShape" height="48" width="208" x="0" y="0" />
          <text className="subgraphText" dominantBaseline="central" textAnchor="middle" x="104" y="24">
            {data.label}
          </text>
          {data.inputs.map((port) => (
            <circle className="subgraphPort" cx="0" cy="24" key={`v-${port}`} r="3" />
          ))}
          {data.outputs.map((port) => (
            <circle className="subgraphPort" cx="208" cy="24" key={`v-${port}`} r="3" />
          ))}
        </svg>
        {data.inputs.map((port) => (
          <Handle
            className="subgraphHandle subgraphInputHandle"
            id={port}
            key={port}
            position={Position.Left}
            style={getCenteredHandleStyle(0, 24)}
            type="target"
          />
        ))}
        {data.outputs.map((port) => (
          <Handle
            className="subgraphHandle subgraphOutputHandle"
            id={port}
            key={port}
            position={Position.Right}
            style={getCenteredHandleStyle(208, 24)}
            type="source"
          />
        ))}
      </div>
    );
  }

  if (data.kind === 'input' || data.kind === 'output') {
    const path =
      data.kind === 'input'
        ? 'M24 0 H144 V48 H24 A24 24 0 0 1 24 0 Z'
        : 'M0 0 H120 A24 24 0 0 1 120 48 H0 Z';

    return (
      <div className={`ioNode ioNode-${data.kind}`}>
        <svg aria-hidden="true" className="shapeSvg" viewBox="0 0 144 48">
          <path className="ioShape" d={path} />
          <text className="ioText" dominantBaseline="central" textAnchor="middle" x="72" y="24">
            {data.label}
          </text>
          {data.inputs.map((port) => (
            <circle className="ioPort" cx="0" cy="24" key={`v-${port}`} r="3" />
          ))}
          {data.outputs.map((port) => (
            <circle className="ioPort" cx="144" cy="24" key={`v-${port}`} r="3" />
          ))}
        </svg>
        {data.inputs.map((port) => (
          <Handle
            className="ioHandle ioInputHandle"
            id={port}
            key={port}
            position={Position.Left}
            style={getCenteredHandleStyle(0, 24)}
            type="target"
          />
        ))}
        {data.outputs.map((port) => (
          <Handle
            className="ioHandle ioOutputHandle"
            id={port}
            key={port}
            position={Position.Right}
            style={getCenteredHandleStyle(144, 24)}
            type="source"
          />
        ))}
      </div>
    );
  }

  if (data.kind === 'receiver') {
    return (
      <div className="receiverNode">
        <svg aria-hidden="true" className="shapeSvg" viewBox="0 0 176 48">
          <path className="receiverShape" d="M0 0 H158 L176 24 L158 48 H0 Z" />
          <text className="receiverText" dominantBaseline="central" textAnchor="middle" x="82" y="24">
            {data.label}
          </text>
          {data.outputs.map((port) => (
            <circle className="receiverPort" cx="176" cy="24" key={`v-${port}`} r="3" />
          ))}
        </svg>
        {data.outputs.map((port) => (
          <Handle
            className="receiverHandle receiverOutputHandle"
            id={port}
            key={port}
            position={Position.Right}
            style={getCenteredHandleStyle(176, 24)}
            type="source"
          />
        ))}
      </div>
    );
  }

  if (data.kind === 'operator') {
    const inputPorts = data.inputs.map((port, index) => {
      const y = data.inputs.length === 1 ? 24 : 8 + index * 32;

      return {
        port,
        x: getOperatorHandleX(y, 'left'),
        y,
      };
    });
    const outputPorts = data.outputs.map((port) => ({
      port,
      x: getOperatorHandleX(24, 'right'),
      y: 24,
    }));

    return (
      <div className="operatorNode" title={data.detail}>
        <svg aria-hidden="true" className="operatorSvg" viewBox="0 0 48 48">
          <circle className="operatorCircle" cx="24" cy="24" r="23" />
          <text className="operatorText" dominantBaseline="central" textAnchor="middle" x="24" y="24">
            {data.label}
          </text>
          {inputPorts.map((entry) => (
            <circle className="operatorPort" cx={entry.x} cy={entry.y} key={entry.port} r="3" />
          ))}
          {outputPorts.map((entry) => (
            <circle className="operatorPort" cx={entry.x} cy={entry.y} key={entry.port} r="3" />
          ))}
        </svg>
        {inputPorts.map((entry) => (
          <Handle
            className="operatorHandle"
            id={entry.port}
            key={entry.port}
            position={Position.Left}
            style={getOperatorHandleStyle(entry.y, 'left')}
            type="target"
          />
        ))}
        {outputPorts.map((entry) => (
          <Handle
            className="operatorHandle"
            id={entry.port}
            key={entry.port}
            position={Position.Right}
            style={getOperatorHandleStyle(entry.y, 'right')}
            type="source"
          />
        ))}
      </div>
    );
  }

  return (
    <div className={`formalNode formalNode-${data.kind}`}>
      <svg aria-hidden="true" className="formalNodeSvg" viewBox="0 0 240 144">
        <rect className="formalNodeShape" height="144" width="240" x="0" y="0" />
      </svg>
      <div className="formalNodeHeader">
        <span className="formalNodeKind">{data.kind}</span>
        <span className="formalNodeTitle">{data.label}</span>
      </div>
      <div className="formalNodeDetail">{data.detail}</div>
      <div className="formalNodeBody">
        <div className="portColumn">
          {data.inputs.map((port, index) => (
            <div className="portRow inputPortRow" key={port}>
              <Handle
                className="formalHandle inputHandle"
                id={port}
                position={Position.Left}
                type="target"
              />
              <span>{port}</span>
            </div>
          ))}
        </div>
        <div className="paramColumn">
          {data.params.map((param) => (
            <label className="paramRow" key={param.id}>
              <span>{param.label}</span>
              {param.editable ? (
                <input
                  className="nodrag paramInput"
                  onChange={(event) =>
                    updateNodeParameter(data.nodeId, param.id, event.target.value)
                  }
                  title="Edit this node parameter."
                  value={param.value}
                />
              ) : (
                <span className="paramValue">{param.value}</span>
              )}
            </label>
          ))}
        </div>
        <div className="portColumn portColumnRight">
          {data.outputs.map((port, index) => (
            <div className="portRow outputPortRow" key={port}>
              <span>{port}</span>
              <Handle
                className="formalHandle outputHandle"
                id={port}
                position={Position.Right}
                type="source"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
