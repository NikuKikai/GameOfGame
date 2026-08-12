import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  getBezierPath,
  MarkerType,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type EdgeProps,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo } from 'react';
import { useWorkbenchStore } from '../store/useWorkbenchStore';
import { FormalNode } from './FormalNode';
import type {
  ActionDefinition,
  DamageModelDefinition,
  FormalNodeData,
  GraphNodeKind,
  PipelineDefinition,
  PipelineEdge,
  PipelineNode,
  StatusTemplateDefinition,
  ValueInstanceDefinition,
  ValueTypeDefinition,
} from '../types';

const nodeTypes = {
  formalNode: FormalNode,
};

function MarkedEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  label,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });
  const markClass = label === '+' ? 'plus' : label === '=' ? 'equals' : 'other';

  return (
    <>
      <BaseEdge id={id} markerEnd={markerEnd} path={edgePath} />
      {label ? (
        <EdgeLabelRenderer>
          <div
            className={`edgeMark edgeMark-${markClass}`}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

const edgeTypes = {
  marked: MarkedEdge,
};
const SNAP_GRID: [number, number] = [16, 16];

function snapPoint(point: { x: number; y: number }): { x: number; y: number } {
  return {
    x: Math.round(point.x / SNAP_GRID[0]) * SNAP_GRID[0],
    y: Math.round(point.y / SNAP_GRID[1]) * SNAP_GRID[1],
  };
}

function makeNodeData(node: PipelineNode): FormalNodeData {
  return {
    nodeId: node.id,
    label: node.label,
    detail: node.detail,
    kind: node.kind,
    inputs: node.inputs,
    outputs: node.outputs,
    params: node.params,
  };
}

function makeVirtualNode(
  id: string,
  label: string,
  detail: string,
  kind: GraphNodeKind,
  inputs: string[],
  outputs: string[],
  params: FormalNodeData['params'] = [],
  focusTarget?: FormalNodeData['focusTarget'],
): FormalNodeData {
  return {
    nodeId: id,
    label,
    detail,
    kind,
    inputs,
    outputs,
    params,
    focusTarget,
  };
}

function buildOverviewEdge(
  id: string,
  source: string,
  target: string,
  sourceHandle: string,
  targetHandle: string,
  label: string,
): Edge {
  return {
    id,
    source,
    target,
    sourceHandle,
    targetHandle,
    label,
    type: 'marked',
    markerEnd: { type: MarkerType.ArrowClosed },
  };
}

function buildEdges(edges: PipelineEdge[], nodes: PipelineNode[]): Edge[] {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));

  return edges.map((edge) => {
    const sourceNode = nodesById.get(edge.source);
    const targetNode = nodesById.get(edge.target);
    const sourceHandle =
      edge.sourceHandle ??
      sourceNode?.outputs.find((output) => targetNode?.inputs.includes(output)) ??
      sourceNode?.outputs[0];
    const targetHandle =
      edge.targetHandle ??
      targetNode?.inputs.find((input) => sourceNode?.outputs.includes(input)) ??
      targetNode?.inputs[0];

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle,
      targetHandle,
      markerEnd: { type: MarkerType.ArrowClosed },
    };
  });
}

function buildActionGraph(action: ActionDefinition): { nodes: Node[]; edges: Edge[] } {
  const positions: Record<string, { x: number; y: number }> = {
    source: { x: 0, y: 112 },
    windup: { x: 256, y: 112 },
    hit: { x: 512, y: 112 },
    'life-output': { x: 800, y: 16 },
    'stagger-output': { x: 800, y: 208 },
  };

  return {
    nodes: action.nodes.map((node) => ({
      id: node.id,
      position: snapPoint(positions[node.id] ?? { x: 0, y: 0 }),
      data: makeNodeData(node),
      type: 'formalNode',
    })),
    edges: buildEdges(action.edges, action.nodes),
  };
}

function buildCommonOverviewGraph(
  valueTypes: ValueTypeDefinition[],
  pipelines: PipelineDefinition[],
  statusTemplates: StatusTemplateDefinition[],
): { nodes: Node[]; edges: Edge[] } {
  const valuePositions: Record<string, { x: number; y: number }> = {
    attack: { x: 512, y: 0 },
    armor: { x: 512, y: 160 },
    life: { x: 512, y: 320 },
  };
  const pipelinePositions: Record<string, { x: number; y: number }> = {
    'attack-growth-template': { x: 144, y: 0 },
    'life-pipeline-template': { x: 144, y: 320 },
  };

  const valueNodes: Node[] = valueTypes.map((valueType, index) => ({
    id: `value-${valueType.id}`,
    position: snapPoint(valuePositions[valueType.id] ?? { x: 512, y: index * 160 }),
    data: makeVirtualNode(
      `value-${valueType.id}`,
      valueType.label,
      valueType.range,
      'type',
      ['effect'],
      ['ref'],
      [],
      { mode: 'valueType', valueTypeId: valueType.id },
    ),
    type: 'formalNode',
  }));

  const pipelineNodes: Node[] = pipelines.map((pipeline, index) => ({
    id: `pipeline-${pipeline.id}`,
    position: snapPoint(pipelinePositions[pipeline.id] ?? { x: 144, y: 768 + index * 160 }),
    data: makeVirtualNode(
      `pipeline-${pipeline.id}`,
      pipeline.label,
      pipeline.inputType,
      'subgraph',
      [pipeline.inputType],
      [pipeline.writesTo],
      [],
      { mode: 'pipelineTemplate', pipelineId: pipeline.id },
    ),
    type: 'formalNode',
  }));

  const statusNodes: Node[] = statusTemplates.map((status, index) => ({
    id: `status-${status.id}`,
    position: snapPoint({ x: 848, y: 848 + index * 160 }),
    data: makeVirtualNode(
      `status-${status.id}`,
      status.label,
      status.driverValueType,
      'status',
      ['trigger'],
      ['breakWindow', 'modifier'],
      [{ id: 'driver', label: 'drv', value: status.driverValueType, editable: false }],
      { mode: 'statusTemplate', statusTemplateId: status.id },
    ),
    type: 'formalNode',
  }));

  return {
    nodes: [...pipelineNodes, ...valueNodes, ...statusNodes],
    edges: [
      buildOverviewEdge(
        'overview-growth-attack',
        'pipeline-attack-growth-template',
        'value-attack',
        'attack',
        'effect',
        '=',
      ),
      buildOverviewEdge(
        'overview-life-intake',
        'pipeline-life-pipeline-template',
        'value-life',
        'life',
        'effect',
        '+',
      ),
    ],
  };
}

function buildPipelineGraph(pipeline: PipelineDefinition): { nodes: Node[]; edges: Edge[] } {
  const lifePipelinePositions: Record<string, { x: number; y: number }> = {
    'life-receiver': { x: 0, y: 176 },
    'life-armor': { x: 0, y: 48 },
    'life-sub': { x: 256, y: 144 },
    'life-out': { x: 480, y: 176 },
  };
  const nodes = pipeline.nodes.map((node, index) => ({
    id: node.id,
    position:
      pipeline.id === 'life-pipeline-template'
        ? snapPoint(lifePipelinePositions[node.id] ?? { x: index * 256, y: 112 })
        : snapPoint({ x: index * 256, y: 112 }),
    data: makeNodeData(node),
    type: 'formalNode',
  }));

  return { nodes, edges: buildEdges(pipeline.edges, pipeline.nodes) };
}

function buildValueTypeGraph(valueType: ValueTypeDefinition): { nodes: Node[]; edges: Edge[] } {
  const nodes: PipelineNode[] = [
    {
      id: 'growth',
      label: 'Growth',
      detail: 'value source',
      kind: 'growth',
      inputs: [],
      outputs: ['base'],
      params: [{ id: 'mode', label: 'mode', value: valueType.persistent ? 'persistent' : 'derived', editable: false }],
    },
    {
      id: 'incoming',
      label: 'Incoming',
      detail: 'pipeline slot',
      kind: 'input',
      inputs: ['payload'],
      outputs: valueType.inputSlots,
      params: [{ id: 'slots', label: 'slots', value: valueType.inputSlots.join(', '), editable: false }],
    },
    {
      id: 'value',
      label: valueType.label,
      detail: valueType.range,
      kind: 'value',
      inputs: ['base', ...valueType.inputSlots],
      outputs: ['current'],
      params: [{ id: 'range', label: 'range', value: valueType.range, editable: false }],
    },
    {
      id: 'threshold',
      label: 'Threshold',
      detail: 'local subgraph',
      kind: 'threshold',
      inputs: ['current'],
      outputs: valueType.thresholds,
      params: [{ id: 'marks', label: 'marks', value: valueType.thresholds.join(', '), editable: false }],
    },
  ];

  return {
    nodes: nodes.map((node, index) => ({
      id: node.id,
      position: snapPoint([
        { x: 288, y: 0 },
        { x: 0, y: 144 },
        { x: 304, y: 144 },
        { x: 304, y: 336 },
      ][index]),
      data: makeNodeData(node),
      type: 'formalNode',
    })),
    edges: buildEdges(
      [
        { id: 'vt-e1', source: 'growth', target: 'value' },
        { id: 'vt-e2', source: 'incoming', target: 'value' },
        { id: 'vt-e3', source: 'value', target: 'threshold' },
      ],
      nodes,
    ),
  };
}

function buildValueInstanceGraph(
  valueInstance: ValueInstanceDefinition,
  incomingPipeline: PipelineDefinition | undefined,
  thresholdPipeline: PipelineDefinition | undefined,
): { nodes: Node[]; edges: Edge[] } {
  const nodes: PipelineNode[] = [
    {
      id: 'growth',
      label: 'Growth',
      detail: 'local source',
      kind: 'growth',
      inputs: [],
      outputs: ['base'],
      params: [{ id: 'binding', label: 'bind', value: valueInstance.growthPipelineId ?? 'local', editable: false }],
    },
    {
      id: 'incoming',
      label: 'Incoming',
      detail: incomingPipeline?.label ?? 'None',
      kind: 'input',
      inputs: ['payload'],
      outputs: ['delta'],
      params: [{ id: 'template', label: 'tpl', value: incomingPipeline?.id ?? 'none', editable: false }],
    },
    {
      id: 'value',
      label: valueInstance.label,
      detail: `${valueInstance.current} / ${valueInstance.max}`,
      kind: 'value',
      inputs: ['base', 'delta'],
      outputs: ['current'],
      params: [
        { id: 'cur', label: 'cur', value: String(valueInstance.current), editable: false },
        { id: 'max', label: 'max', value: String(valueInstance.max), editable: false },
      ],
    },
    {
      id: 'threshold',
      label: 'Threshold',
      detail: thresholdPipeline?.label ?? 'None',
      kind: 'threshold',
      inputs: ['current'],
      outputs: ['event'],
      params: [{ id: 'template', label: 'tpl', value: thresholdPipeline?.id ?? 'none', editable: false }],
    },
  ];

  return {
    nodes: nodes.map((node, index) => ({
      id: node.id,
      position: snapPoint([
        { x: 288, y: 0 },
        { x: 0, y: 144 },
        { x: 304, y: 144 },
        { x: 304, y: 336 },
      ][index]),
      data: makeNodeData(node),
      type: 'formalNode',
    })),
    edges: buildEdges(
      [
        { id: 'vi-e1', source: 'growth', target: 'value' },
        { id: 'vi-e2', source: 'incoming', target: 'value' },
        { id: 'vi-e3', source: 'value', target: 'threshold' },
      ],
      nodes,
    ),
  };
}

function buildDamageModelGraph(model: DamageModelDefinition): { nodes: Node[]; edges: Edge[] } {
  const nodes: PipelineNode[] = [
    {
      id: 'input',
      label: 'Input',
      detail: model.inputType,
      kind: 'input',
      inputs: ['payload'],
      outputs: ['raw'],
      params: [{ id: 'type', label: 'type', value: model.inputType, editable: false }],
    },
    {
      id: 'params',
      label: 'Reads',
      detail: 'context values',
      kind: 'read',
      inputs: [],
      outputs: ['context'],
      params: model.parameters.map((param) => ({
        id: param,
        label: 'read',
        value: param,
        editable: false,
      })),
    },
    {
      id: 'model',
      label: model.label,
      detail: 'compute',
      kind: 'model',
      inputs: ['raw', 'context'],
      outputs: ['delta'],
      params: [{ id: 'formula', label: 'fn', value: 'atk * power * mult', editable: false }],
    },
    {
      id: 'out',
      label: 'Output',
      detail: 'value delta payload',
      kind: 'output',
      inputs: ['delta'],
      outputs: ['payload'],
      params: [{ id: 'mode', label: 'mode', value: 'delta', editable: false }],
    },
  ];

  return {
    nodes: nodes.map((node, index) => ({
      id: node.id,
      position: snapPoint([
        { x: 0, y: 144 },
        { x: 272, y: 0 },
        { x: 288, y: 144 },
        { x: 560, y: 144 },
      ][index]),
      data: makeNodeData(node),
      type: 'formalNode',
    })),
    edges: buildEdges(
      [
        { id: 'dm-e1', source: 'input', target: 'model' },
        { id: 'dm-e2', source: 'params', target: 'model' },
        { id: 'dm-e3', source: 'model', target: 'out' },
      ],
      nodes,
    ),
  };
}

function buildStatusTemplateGraph(status: StatusTemplateDefinition): { nodes: Node[]; edges: Edge[] } {
  const nodes: PipelineNode[] = [
    {
      id: 'driver',
      label: 'Driver',
      detail: status.driverValueType,
      kind: 'value',
      inputs: ['current'],
      outputs: ['threshold'],
      params: [{ id: 'type', label: 'type', value: status.driverValueType, editable: false }],
    },
    {
      id: 'template',
      label: status.label,
      detail: 'status template',
      kind: 'status',
      inputs: ['threshold'],
      outputs: ['modifier', 'lock'],
      params: [{ id: 'duration', label: 'sec', value: '6.0' }],
    },
    {
      id: 'output-a',
      label: 'Output',
      detail: status.outputs[0] ?? 'output',
      kind: 'output',
      inputs: ['modifier'],
      outputs: ['target.damageTakenMult'],
      params: [{ id: 'mult', label: 'mult', value: '1.3' }],
    },
    {
      id: 'output-b',
      label: 'Output',
      detail: status.outputs[1] ?? 'output',
      kind: 'output',
      inputs: ['lock'],
      outputs: ['target.heavyActionLock'],
      params: [{ id: 'mode', label: 'mode', value: 'disable', editable: false }],
    },
  ];

  return {
    nodes: nodes.map((node, index) => ({
      id: node.id,
      position: snapPoint([
        { x: 0, y: 128 },
        { x: 256, y: 128 },
        { x: 544, y: 16 },
        { x: 544, y: 208 },
      ][index]),
      data: makeNodeData(node),
      type: 'formalNode',
    })),
    edges: buildEdges(
      [
        { id: 'st-e1', source: 'driver', target: 'template' },
        { id: 'st-e2', source: 'template', target: 'output-a' },
        { id: 'st-e3', source: 'template', target: 'output-b' },
      ],
      nodes,
    ),
  };
}

export function FocusGraph() {
  const focus = useWorkbenchStore((state) => state.focus);
  const selectFocus = useWorkbenchStore((state) => state.selectFocus);
  const actions = useWorkbenchStore((state) => state.actions);
  const valueTypes = useWorkbenchStore((state) => state.valueTypes);
  const valueInstances = useWorkbenchStore((state) => state.valueInstances);
  const pipelines = useWorkbenchStore((state) => state.pipelineTemplates);
  const damageModels = useWorkbenchStore((state) => state.damageModels);
  const statusTemplates = useWorkbenchStore((state) => state.statusTemplates);

  const graph = useMemo(() => {
    if (focus.mode === 'commonOverview') {
      return buildCommonOverviewGraph(valueTypes, pipelines, statusTemplates);
    }

    if (focus.mode === 'action') {
      const action = actions.find((entry) => entry.id === focus.actionId);
      return action ? buildActionGraph(action) : { nodes: [], edges: [] };
    }

    if (focus.mode === 'valueType') {
      const valueType = valueTypes.find((entry) => entry.id === focus.valueTypeId);
      return valueType ? buildValueTypeGraph(valueType) : { nodes: [], edges: [] };
    }

    if (focus.mode === 'valueInstance') {
      const valueInstance = valueInstances.find((entry) => entry.id === focus.valueInstanceId);
      const incoming = pipelines.find((entry) => entry.id === valueInstance?.incomingPipelineId);
      const threshold = pipelines.find((entry) => entry.id === valueInstance?.thresholdPipelineId);
      return valueInstance
        ? buildValueInstanceGraph(valueInstance, incoming, threshold)
        : { nodes: [], edges: [] };
    }

    if (focus.mode === 'pipelineTemplate') {
      const pipeline = pipelines.find((entry) => entry.id === focus.pipelineId);
      return pipeline ? buildPipelineGraph(pipeline) : { nodes: [], edges: [] };
    }

    if (focus.mode === 'damageModel') {
      const damageModel = damageModels.find((entry) => entry.id === focus.damageModelId);
      return damageModel ? buildDamageModelGraph(damageModel) : { nodes: [], edges: [] };
    }

    const status = statusTemplates.find((entry) => entry.id === focus.statusTemplateId);
    return status ? buildStatusTemplateGraph(status) : { nodes: [], edges: [] };
  }, [actions, damageModels, focus, pipelines, statusTemplates, valueInstances, valueTypes]);
  const [nodes, setNodes, onNodesChange] = useNodesState(graph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(graph.edges);

  useEffect(() => {
    setNodes(graph.nodes);
    setEdges(graph.edges);
  }, [graph, setEdges, setNodes]);

  return (
    <section className="graphPanel">
      <ReactFlow
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDoubleClick={(_, node) => {
          const data = node.data as FormalNodeData;
          if (data.focusTarget) {
            selectFocus(data.focusTarget);
          }
        }}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
        zoomOnDoubleClick={false}
        zoomOnScroll
        panOnDrag
        snapGrid={SNAP_GRID}
        snapToGrid
      >
        <Background color="#2b323a" gap={SNAP_GRID[0]} />
        <MiniMap
          pannable
          zoomable={false}
          nodeColor="#54616f"
          maskColor="rgba(11, 14, 18, 0.5)"
        />
        <Controls showInteractive={false} />
      </ReactFlow>
    </section>
  );
}
