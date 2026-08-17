import type { Node, NodeProps } from '@xyflow/react';
import type { FormalNodeData } from '../types';
import { BoxNode } from './formalNode/BoxNode';
import { ConstantNode } from './formalNode/ConstantNode';
import { OperatorNode } from './formalNode/OperatorNode';
import { RegisterNode } from './formalNode/RegisterNode';
import { ScopeNode } from './formalNode/ScopeNode';
import { StateNode } from './formalNode/StateNode';
import { TimelineTriggerNode } from './formalNode/TimelineTriggerNode';

type FormalFlowNode = Node<FormalNodeData, 'formalNode'>;

export function FormalNode({ data }: NodeProps<FormalFlowNode>) {
  if (data.kind === 'scope') {
    return <ScopeNode data={data} />;
  }

  if (data.kind === 'state') {
    return <StateNode data={data} />;
  }

  if (data.kind === 'constant') {
    return <ConstantNode data={data} />;
  }

  if (data.kind === 'operator') {
    return <OperatorNode data={data} />;
  }

  if (data.kind === 'register') {
    return <RegisterNode data={data} />;
  }

  if (data.kind === 'trigger' && data.triggerType === 'timeline') {
    return <TimelineTriggerNode data={data} />;
  }

  return <BoxNode data={data} />;
}
