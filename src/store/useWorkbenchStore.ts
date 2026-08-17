import { create } from 'zustand';
import { sampleGraph } from '../data/sampleData';
import { autoLayoutGraph } from '../lib/autoLayout';
import type { EffectMode, LogEntry, RuntimeObject, RuntimeValue, SystemGraph, SystemNode, TimelinePort } from '../types';

type TimelineInstance = {
  id: string;
  nodeId: string;
  nextIndex: number;
  startTick: number;
};

type WorkbenchState = {
  graph: SystemGraph;
  currentTick: number;
  timelineInstances: TimelineInstance[];
  selectedNodeId: string;
  log: LogEntry[];
  selectedNode: () => SystemNode | undefined;
  selectNode: (nodeId: string) => void;
  updateNodeLabel: (nodeId: string, label: string) => void;
  updateNodeParameter: (nodeId: string, parameterId: string, value: string) => void;
  updateEffectMode: (nodeId: string, mode: EffectMode) => void;
  updateTimelinePort: (nodeId: string, portId: string, patch: Partial<Pick<TimelinePort, 'label' | 'port' | 'tick'>>) => void;
  resizeTimelinePorts: (nodeId: string, count: number) => void;
  updateNodeSize: (nodeId: string, size: { width: number; height: number }) => void;
  updateNodePosition: (nodeId: string, position: { x: number; y: number }) => void;
  updateNodePositions: (positions: Record<string, { x: number; y: number }>) => void;
  triggerInteractive: (nodeId: string) => void;
  triggerManual: () => void;
  stepTimeline: () => void;
  runTimelines: () => void;
  resetSample: () => void;
};

const initialPositions = autoLayoutGraph(sampleGraph);

function cloneGraph(graph: SystemGraph): SystemGraph {
  return {
    nodes: graph.nodes.map((node) => ({
      ...node,
      current: cloneValue(node.current),
      timelinePorts: node.timelinePorts?.map((port) => ({ ...port })),
      params: node.params.map((param) => ({ ...param })),
    })),
    edges: graph.edges.map((edge) => ({ ...edge })),
  };
}

function cloneValue(value: RuntimeValue | undefined): RuntimeValue | undefined {
  if (!value || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, cloneValue(entry)])) as RuntimeObject;
}

function buildLog(label: string): LogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label,
  };
}

function readParameter(node: SystemNode, parameterId: string) {
  return node.params.find((param) => param.id === parameterId)?.value ?? '';
}

function parseConstant(node: SystemNode) {
  const raw = readParameter(node, 'value');
  if (raw === 'true') {
    return true;
  }
  if (raw === 'false') {
    return false;
  }

  return Number(raw);
}

function evaluateOperator(node: SystemNode, inputs: Record<string, RuntimeValue>) {
  if (node.operatorType === 'multiply') {
    return Number(inputs.a ?? 0) * Number(inputs.b ?? 0);
  }
  if (node.operatorType === 'subtract') {
    return Number(inputs.a ?? 0) - Number(inputs.b ?? 0);
  }
  if (node.operatorType === 'lessOrEqual') {
    return Number(inputs.a ?? 0) <= Number(inputs.b ?? 0);
  }
  if (node.operatorType === 'negate') {
    return -Number(inputs.value ?? 0);
  }

  return 0;
}

type StateReference = {
  node: SystemNode;
  get: () => RuntimeValue;
  set: (value: RuntimeValue) => void;
};

function isRuntimeObject(value: RuntimeValue): value is RuntimeObject {
  return typeof value === 'object' && value !== null;
}

function readNodeNumber(node: SystemNode, parameterId: string, fallback: number) {
  const value = Number(readParameter(node, parameterId));

  return Number.isFinite(value) ? value : fallback;
}

function getNodeBounds(node: SystemNode) {
  const position = getNodePosition(node);

  return {
    ...position,
    width: readNodeNumber(node, 'width', 80),
    height: readNodeNumber(node, 'height', 48),
  };
}

function findContainingScopes(node: SystemNode, graph: SystemGraph) {
  const bounds = getNodeBounds(node);
  const center = {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  };

  return graph.nodes
    .filter((candidate) => candidate.kind === 'scope' && candidate.id !== node.id)
    .filter((scope) => {
      const scopeBounds = getNodeBounds(scope);

      return (
        center.x >= scopeBounds.x &&
        center.x <= scopeBounds.x + scopeBounds.width &&
        center.y >= scopeBounds.y &&
        center.y <= scopeBounds.y + scopeBounds.height
      );
    })
    .sort((a, b) => getNodeBounds(a).width * getNodeBounds(a).height - getNodeBounds(b).width * getNodeBounds(b).height);
}

function findScopeOwnerEdge(node: SystemNode, graph: SystemGraph) {
  const scope = findContainingScopes(node, graph)[0];

  return scope
    ? graph.edges.find(
        (edge) => edge.kind === 'value' && edge.target === scope.id && edge.targetHandle === 'owner',
      )
    : undefined;
}

function resolveStateReference(
  node: SystemNode,
  graph: SystemGraph,
  cache: Map<string, RuntimeValue>,
): StateReference {
  const ownerEdge =
    graph.edges.find(
      (edge) => edge.kind === 'value' && edge.target === node.id && edge.targetHandle === 'owner',
    ) ?? findScopeOwnerEdge(node, graph);

  if (ownerEdge) {
    const owner = evaluateNode(ownerEdge.source, graph, cache);
    if (isRuntimeObject(owner)) {
      return {
        node,
        get: () => owner[node.label] ?? 0,
        set: (value) => {
          owner[node.label] = value;
        },
      };
    }
  }

  return {
    node,
    get: () => node.current ?? 0,
    set: (value) => {
      node.current = value;
    },
  };
}

function evaluateNode(nodeId: string, graph: SystemGraph, cache: Map<string, RuntimeValue>): RuntimeValue {
  if (cache.has(nodeId)) {
    return cache.get(nodeId) ?? 0;
  }

  const node = graph.nodes.find((entry) => entry.id === nodeId);
  if (!node) {
    return 0;
  }

  if (node.kind === 'state' || node.kind === 'register') {
    const value = node.kind === 'state' ? resolveStateReference(node, graph, cache).get() : node.current ?? 0;
    cache.set(nodeId, value);
    return value;
  }

  if (node.kind === 'constant') {
    const value = parseConstant(node);
    cache.set(nodeId, value);
    return value;
  }

  const inputValues = node.inputs.reduce<Record<string, RuntimeValue>>((result, input) => {
    const edge = graph.edges.find(
      (entry) => entry.kind === 'value' && entry.target === nodeId && entry.targetHandle === input.id,
    );

    if (edge) {
      result[input.id] = evaluateNode(edge.source, graph, cache);
    }

    return result;
  }, {});

  let value: RuntimeValue = 0;

  if (node.kind === 'operator' && node.operatorType) {
    value = evaluateOperator(node, inputValues);
  }

  cache.set(nodeId, value);
  return value;
}

function applyEffect(
  target: StateReference,
  amount: RuntimeValue,
  mode: 'add' | 'set' | 'multiply',
) {
  if (mode === 'set') {
    target.set(amount);
    return;
  }

  const current = Number(target.get() ?? 0);
  const numericAmount = Number(amount);
  let nextValue: RuntimeValue;

  if (mode === 'multiply') {
    nextValue = current * numericAmount;
  } else {
    nextValue = current + numericAmount;
  }

  if (typeof nextValue === 'number') {
    if (typeof target.node.min === 'number') {
      nextValue = Math.max(target.node.min, nextValue);
    }
    if (typeof target.node.max === 'number') {
      nextValue = Math.min(target.node.max, nextValue);
    }
  }

  target.set(nextValue);
}

function runTriggeredNode(
  nodeId: string,
  graph: SystemGraph,
  cache: Map<string, RuntimeValue>,
  log: LogEntry[],
) {
  const node = graph.nodes.find((entry) => entry.id === nodeId);
  if (!node) {
    return;
  }

  if (node.kind === 'trigger' && node.triggerType === 'truth') {
    runTruthTrigger(node, graph, cache, log);
    return;
  }

  if (node.kind === 'trigger' && node.triggerType === 'timeline') {
    return;
  }

  if (node.kind === 'register') {
    const valueEdge = graph.edges.find(
      (edge) => edge.kind === 'value' && edge.target === node.id && edge.targetHandle === 'value',
    );
    node.current = valueEdge ? evaluateNode(valueEdge.source, graph, cache) : 0;
    log.push(buildLog(`${node.label}: ${String(node.current)}`));
    cache.clear();
    runAutomaticTruthTriggers(graph, cache, log);
    return;
  }

  if (node.kind !== 'effect') {
    return;
  }

  const valueEdge = graph.edges.find(
    (edge) => edge.kind === 'value' && edge.target === nodeId && edge.targetHandle === 'value',
  );
  const sampledValue = valueEdge ? evaluateNode(valueEdge.source, graph, cache) : 0;

  graph.edges
    .filter((edge) => edge.kind === 'effect' && edge.source === nodeId)
    .forEach((edge) => {
      const target = graph.nodes.find((entry) => entry.id === edge.target);
      if (!target || target.kind !== 'state') {
        return;
      }

      const mode = readParameter(node, 'mode');
      applyEffect(resolveStateReference(target, graph, cache), sampledValue, mode === '=' ? 'set' : mode === '×' ? 'multiply' : 'add');
      log.push(buildLog(`${node.label} ${mode || '+'} ${target.label}: ${String(sampledValue)}`));
    });

  cache.clear();
  runAutomaticTruthTriggers(graph, cache, log);
}

function createTimelineInstance(nodeId: string, startTick: number): TimelineInstance {
  return {
    id: `${nodeId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    nodeId,
    nextIndex: 0,
    startTick,
  };
}

function timelinePorts(node: SystemNode) {
  return [...(node.timelinePorts ?? [])].sort((a, b) => a.tick - b.tick);
}

function runTimelineStep(
  graph: SystemGraph,
  instances: TimelineInstance[],
  currentTick: number,
  log: LogEntry[],
) {
  const nextInstances: TimelineInstance[] = [];

  instances.forEach((instance) => {
    const node = graph.nodes.find((entry) => entry.id === instance.nodeId);
    if (!node) {
      return;
    }

    const ports = timelinePorts(node);
    const cache = new Map<string, RuntimeValue>();
    let nextIndex = instance.nextIndex;
    const localTick = currentTick - instance.startTick;

    while (ports[nextIndex] && ports[nextIndex].tick <= localTick) {
      const port = ports[nextIndex];
      log.push(buildLog(`${node.label}.${port.label} @ ${port.tick}`));
      graph.edges
        .filter(
          (edge) =>
            edge.kind === 'trigger' &&
            edge.source === node.id &&
            edge.sourceHandle === port.port,
        )
        .forEach((edge) => runTriggeredNode(edge.target, graph, cache, log));
      nextIndex += 1;
    }

    if (nextIndex < ports.length) {
      nextInstances.push({
        ...instance,
        nextIndex,
      });
    }
  });

  return nextInstances;
}

function runTimelinesToEnd(
  graph: SystemGraph,
  instances: TimelineInstance[],
  currentTick: number,
  log: LogEntry[],
) {
  let nextInstances = instances;
  let nextTick = currentTick;
  let guard = 0;

  while (nextInstances.length > 0 && guard < 10000) {
    nextInstances = runTimelineStep(graph, nextInstances, nextTick, log);
    nextTick += 1;
    guard += 1;
  }

  if (guard >= 10000) {
    log.push(buildLog('Timeline run stopped'));
  }

  return {
    currentTick: nextTick,
    timelineInstances: nextInstances,
  };
}

function runTruthTrigger(
  node: SystemNode,
  graph: SystemGraph,
  cache: Map<string, RuntimeValue>,
  log: LogEntry[],
) {
    const conditionEdge = graph.edges.find(
      (edge) => edge.kind === 'value' && edge.target === node.id && edge.targetHandle === 'value',
    );
    const isOpen = conditionEdge ? Boolean(evaluateNode(conditionEdge.source, graph, cache)) : false;
    const wasOpen = Boolean(node.current);

    if (!isOpen) {
      node.current = false;
      log.push(buildLog(`${node.label}: blocked`));
      return;
    }

    node.current = true;

    if (wasOpen) {
      return;
    }

    graph.edges
      .filter((edge) => edge.kind === 'trigger' && edge.source === node.id)
      .forEach((edge) => runTriggeredNode(edge.target, graph, cache, log));
}

function runAutomaticTruthTriggers(
  graph: SystemGraph,
  cache: Map<string, RuntimeValue>,
  log: LogEntry[],
) {
  graph.nodes
    .filter(
      (node) =>
        node.kind === 'trigger' &&
        node.triggerType === 'truth',
    )
    .forEach((node) => runTruthTrigger(node, graph, cache, log));
}

function runInteractive(graph: SystemGraph, currentTick: number, nodeId: string) {
  const cache = new Map<string, RuntimeValue>();
  const log: LogEntry[] = [];
  const timelineInstances: TimelineInstance[] = [];

  graph.edges
    .filter((edge) => edge.kind === 'trigger' && edge.source === nodeId)
    .forEach((edge) => {
      const target = graph.nodes.find((node) => node.id === edge.target);
      if (target?.triggerType === 'timeline') {
        timelineInstances.push(createTimelineInstance(target.id, currentTick));
        log.push(buildLog(`${target.label}: start`));
        return;
      }

      runTriggeredNode(edge.target, graph, cache, log);
    });

  return { log, timelineInstances };
}

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  graph: cloneGraph(sampleGraph),
  currentTick: 0,
  timelineInstances: [],
  selectedNodeId: 'life',
  log: [buildLog('Sample loaded')],
  selectedNode: () => get().graph.nodes.find((node) => node.id === get().selectedNodeId),
  selectNode: (nodeId) => set({ selectedNodeId: nodeId }),
  updateNodeLabel: (nodeId, label) =>
    set((state) => ({
      graph: {
        ...state.graph,
        nodes: state.graph.nodes.map((node) =>
          node.id === nodeId ? { ...node, label } : node,
        ),
      },
    })),
  updateNodeParameter: (nodeId, parameterId, value) =>
    set((state) => ({
      graph: {
        ...state.graph,
        nodes: state.graph.nodes.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                displayValue:
                  node.kind === 'constant' && parameterId === 'value' ? value : node.displayValue,
                params: node.params.map((param) =>
                  param.id === parameterId ? { ...param, value } : param,
                ),
              }
            : node,
        ),
      },
    })),
  updateEffectMode: (nodeId, mode) =>
    set((state) => ({
      graph: {
        ...state.graph,
        nodes: state.graph.nodes.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                params: node.params.map((param) =>
                  param.id === 'mode' ? { ...param, value: mode } : param,
                ),
              }
            : node,
        ),
      },
    })),
  updateTimelinePort: (nodeId, portId, patch) =>
    set((state) => {
      let previousPortName = '';
      let nextPortName = '';

      const nodes = state.graph.nodes.map((node) => {
          if (node.id !== nodeId || !node.timelinePorts) {
            return node;
          }

          previousPortName = node.timelinePorts.find((port) => port.id === portId)?.port ?? '';
          const patchedPorts = node.timelinePorts.map((port) =>
            port.id === portId ? { ...port, ...patch } : port,
          );
          const monotonicPorts = patchedPorts.map((port, index, ports) => {
            const previousTick = index > 0 ? ports[index - 1].tick : 0;
            const nextTick = index < ports.length - 1 ? ports[index + 1].tick : Number.MAX_SAFE_INTEGER;
            const tick = Math.min(Math.max(port.tick, previousTick), nextTick);

            return {
              ...port,
              tick,
            };
          });

          return {
            ...node,
            outputs: monotonicPorts.map((port) => ({ id: port.port, kind: 'trigger' as const })),
            timelinePorts: monotonicPorts,
          };
        });
      nextPortName =
        nodes.find((node) => node.id === nodeId)?.timelinePorts?.find((port) => port.id === portId)?.port ?? '';

      return {
        graph: {
          ...state.graph,
          nodes,
          edges:
            previousPortName && nextPortName && previousPortName !== nextPortName
              ? state.graph.edges.map((edge) =>
                  edge.source === nodeId && edge.sourceHandle === previousPortName
                    ? { ...edge, sourceHandle: nextPortName }
                    : edge,
                )
              : state.graph.edges,
        },
      };
    }),
  resizeTimelinePorts: (nodeId, count) =>
    set((state) => {
      const removedPorts = new Set<string>();
      const nodes = state.graph.nodes.map((node) => {
          if (node.id !== nodeId || node.triggerType !== 'timeline') {
            return node;
          }

          const currentPorts = node.timelinePorts ?? [];
          const nextCount = Math.max(1, count);
          const nextPorts = [...currentPorts];
          currentPorts.slice(nextCount).forEach((port) => removedPorts.add(port.port));

          while (nextPorts.length < nextCount) {
            const index = nextPorts.length;
            const previous = nextPorts[index - 1];
            const portName = `out${index}`;
            nextPorts.push({
              id: `${node.id}-${portName}`,
              label: portName,
              port: portName,
              tick: previous?.tick ?? 0,
            });
          }

          if (nextPorts.length > nextCount) {
            nextPorts.length = nextCount;
          }

          return {
            ...node,
            outputs: nextPorts.map((port) => ({ id: port.port, kind: 'trigger' as const })),
            timelinePorts: nextPorts,
          };
        });

      return {
        graph: {
          ...state.graph,
          nodes,
          edges:
            removedPorts.size > 0
              ? state.graph.edges.filter(
                  (edge) => !(edge.source === nodeId && edge.sourceHandle && removedPorts.has(edge.sourceHandle)),
                )
              : state.graph.edges,
        },
      };
    }),
  updateNodeSize: (nodeId, size) =>
    set((state) => ({
      graph: {
        ...state.graph,
        nodes: state.graph.nodes.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                params: [
                  ...node.params.filter((param) => param.id !== 'width' && param.id !== 'height'),
                  { id: 'width', label: 'width', value: String(size.width), editable: false },
                  { id: 'height', label: 'height', value: String(size.height), editable: false },
                ],
              }
            : node,
        ),
      },
    })),
  updateNodePosition: (nodeId, position) =>
    set((state) => ({
      graph: {
        ...state.graph,
        nodes: state.graph.nodes.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                params: [
                  ...node.params.filter((param) => param.id !== 'x' && param.id !== 'y'),
                  { id: 'x', label: 'x', value: String(position.x), editable: false },
                  { id: 'y', label: 'y', value: String(position.y), editable: false },
                ],
              }
            : node,
        ),
      },
    })),
  updateNodePositions: (positions) =>
    set((state) => ({
      graph: {
        ...state.graph,
        nodes: state.graph.nodes.map((node) => {
          const position = positions[node.id];

          return position
            ? {
                ...node,
                params: [
                  ...node.params.filter((param) => param.id !== 'x' && param.id !== 'y'),
                  { id: 'x', label: 'x', value: String(position.x), editable: false },
                  { id: 'y', label: 'y', value: String(position.y), editable: false },
                ],
              }
            : node;
        }),
      },
    })),
  triggerInteractive: (nodeId) =>
    set((state) => {
      const graph = cloneGraph(state.graph);
      const result = runInteractive(graph, state.currentTick, nodeId);
      const firstStepLog: LogEntry[] = [];
      const nextTimelineInstances = runTimelineStep(graph, result.timelineInstances, state.currentTick, firstStepLog);

      return {
        graph,
        timelineInstances: [...state.timelineInstances, ...nextTimelineInstances],
        log: [...firstStepLog, ...result.log, ...state.log].slice(0, 12),
      };
    }),
  triggerManual: () => get().triggerInteractive('manual'),
  stepTimeline: () =>
    set((state) => {
      const graph = cloneGraph(state.graph);
      const nextLog: LogEntry[] = [];
      const nextTick = state.currentTick + 1;
      const timelineInstances = runTimelineStep(graph, state.timelineInstances, nextTick, nextLog);

      return {
        currentTick: nextTick,
        graph,
        timelineInstances,
        log: [...nextLog, ...state.log].slice(0, 12),
      };
    }),
  runTimelines: () =>
    set((state) => {
      const graph = cloneGraph(state.graph);
      const nextLog: LogEntry[] = [];
      const result = runTimelinesToEnd(graph, state.timelineInstances, state.currentTick + 1, nextLog);

      return {
        currentTick: result.currentTick,
        graph,
        timelineInstances: result.timelineInstances,
        log: [...nextLog, ...state.log].slice(0, 12),
      };
    }),
  resetSample: () =>
    set({
      graph: cloneGraph(sampleGraph),
      currentTick: 0,
      timelineInstances: [],
      selectedNodeId: 'life',
      log: [buildLog('Sample reset')],
    }),
}));

export function getNodePosition(node: SystemNode) {
  const rawX = readParameter(node, 'x');
  const rawY = readParameter(node, 'y');
  const x = Number(rawX);
  const y = Number(rawY);

  if (rawX !== '' && rawY !== '' && Number.isFinite(x) && Number.isFinite(y)) {
    return { x, y };
  }

  return initialPositions[node.id] ?? { x: 0, y: 0 };
}
