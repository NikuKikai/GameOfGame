import { Handle, Position } from '@xyflow/react';
import type { FormalNodeData, OperatorType } from '../../types';
import {
  PORT_RADIUS,
  centeredHandle,
  nodeLayout,
  operatorX,
  portClass,
  portY,
} from './nodeViewUtils';

function operatorSymbol(operatorType?: OperatorType) {
  if (operatorType === 'multiply') {
    return '×';
  }
  if (operatorType === 'subtract') {
    return '−';
  }
  if (operatorType === 'lessOrEqual') {
    return '≤';
  }
  if (operatorType === 'negate') {
    return 'Neg';
  }

  return '';
}

export function OperatorNode({ data }: { data: FormalNodeData }) {
  const symbol = operatorSymbol(data.operatorType);
  const layout = nodeLayout(data);
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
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
        <text
          className={`operatorText ${symbol.length > 1 ? 'operatorText-small' : ''}`}
          dominantBaseline="central"
          textAnchor="middle"
          x={centerX}
          y={centerY}
        >
          {symbol}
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
