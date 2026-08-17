export type EdgeKind = 'value' | 'trigger' | 'effect';
export type EffectMode = '+' | '=' | '×';
export type TriggerType = 'interactive' | 'truth' | 'timeline';
export type OperatorType = 'multiply' | 'subtract' | 'lessOrEqual' | 'negate';
export type NodeKind =
  | 'scope'
  | 'state'
  | 'constant'
  | 'operator'
  | 'register'
  | 'trigger'
  | 'effect'
  | 'sequence';

export type NodeParameter = {
  id: string;
  label: string;
  value: string;
  editable: boolean;
};

export type PortKind = EdgeKind;

export type NodePort = {
  id: string;
  kind: PortKind;
};

export type RuntimeValue = number | boolean | RuntimeObject;

export type RuntimeObject = {
  [key: string]: RuntimeValue;
};

export type SystemNode = {
  id: string;
  label: string;
  displayValue?: string;
  kind: NodeKind;
  operatorType?: OperatorType;
  triggerType?: TriggerType;
  timelinePorts?: TimelinePort[];
  inputs: NodePort[];
  outputs: NodePort[];
  params: NodeParameter[];
  current?: RuntimeValue;
  min?: number;
  max?: number;
};

export type TimelinePort = {
  id: string;
  label: string;
  port: string;
  tick: number;
};

export type SystemEdge = {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  sourceHandle?: string;
  targetHandle?: string;
};

export type SystemGraph = {
  nodes: SystemNode[];
  edges: SystemEdge[];
};

export type LogEntry = {
  id: string;
  label: string;
};

export type FormalNodeData = SystemNode & {
  nodeId: string;
};
