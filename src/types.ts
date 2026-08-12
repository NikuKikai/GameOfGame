export type DefinitionGroup = 'common' | 'actors';
export type CommonEntryType =
  | 'valueType'
  | 'damageModel'
  | 'pipelineTemplate'
  | 'statusTemplate'
  | 'sourceTemplate';
export type ValueSlotKind = 'delta' | 'set' | 'multiplier';
export type GraphNodeKind =
  | 'source'
  | 'timeline'
  | 'event'
  | 'output'
  | 'input'
  | 'model'
  | 'operator'
  | 'read'
  | 'receiver'
  | 'modifier'
  | 'subgraph'
  | 'type'
  | 'value'
  | 'threshold'
  | 'growth'
  | 'status';
export type FocusMode =
  | 'commonOverview'
  | 'action'
  | 'valueInstance'
  | 'valueType'
  | 'pipelineTemplate'
  | 'damageModel'
  | 'statusTemplate';

export type ValueTypeDefinition = {
  id: string;
  label: string;
  range: string;
  persistent: boolean;
  inputSlots: ValueSlotKind[];
  thresholds: string[];
  notes: string[];
};

export type PipelineNode = {
  id: string;
  label: string;
  detail: string;
  kind: GraphNodeKind;
  inputs: string[];
  outputs: string[];
  params: NodeParameter[];
};

export type NodeParameter = {
  id: string;
  label: string;
  value: string;
  editable: boolean;
};

export type PipelineEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
};

export type PipelineDefinition = {
  id: string;
  label: string;
  inputType: string;
  outputType: string;
  writesTo: string;
  nodes: PipelineNode[];
  edges: PipelineEdge[];
};

export type DamageModelDefinition = {
  id: string;
  label: string;
  inputType: string;
  parameters: string[];
  summary: string[];
};

export type StatusTemplateDefinition = {
  id: string;
  label: string;
  driverValueType: string;
  outputs: string[];
  summary: string[];
};

export type SourceTemplateDefinition = {
  id: string;
  label: string;
  category: 'manual' | 'ai' | 'system';
  summary: string[];
};

export type ValueInstanceDefinition = {
  id: string;
  actorId: string;
  valueTypeId: string;
  label: string;
  current: number;
  min: number;
  max: number;
  incomingPipelineId: string;
  thresholdPipelineId: string;
  growthPipelineId?: string;
};

export type ActionOutputDefinition = {
  id: string;
  payloadType: string;
  targetValueTypeId: string;
  detail: string;
};

export type ActionDefinition = {
  id: string;
  actorId: string;
  label: string;
  sourceTemplateId: string;
  timeline: {
    windup: number;
    hit: number;
    recover: number;
    cooldown: number;
  };
  reads: string[];
  outputs: ActionOutputDefinition[];
  nodes: PipelineNode[];
  edges: PipelineEdge[];
};

export type ActorDefinition = {
  id: string;
  label: string;
  valueInstanceIds: string[];
  actionIds: string[];
};

export type FocusSelection =
  | { mode: 'commonOverview' }
  | { mode: 'action'; actorId: string; actionId: string }
  | { mode: 'valueInstance'; actorId: string; valueInstanceId: string }
  | { mode: 'valueType'; valueTypeId: string }
  | { mode: 'pipelineTemplate'; pipelineId: string }
  | { mode: 'damageModel'; damageModelId: string }
  | { mode: 'statusTemplate'; statusTemplateId: string };

export type LogEntry = {
  id: string;
  label: string;
};

export type FormalNodeData = {
  nodeId: string;
  label: string;
  detail: string;
  kind: GraphNodeKind;
  inputs: string[];
  outputs: string[];
  params: NodeParameter[];
  focusTarget?: FocusSelection;
};
