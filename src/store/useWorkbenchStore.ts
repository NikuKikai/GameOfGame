import { create } from 'zustand';
import { sampleGraph } from '../data/sampleData';
import type { EffectMode, LogEntry, SystemGraph, SystemNode, TimelinePort } from '../types';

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
  updateNodePosition: (nodeId: string, position: { x: number; y: number }) => void;
  triggerManual: () => void;
  stepTimeline: () => void;
  runTimelines: () => void;
  resetSample: () => void;
};

const initialPositions: Record<string, { x: number; y: number }> = {
  manual: { x: 32, y: 224 },
  'skill-timeline': { x: 176, y: 224 },
  attack: { x: 32, y: 48 },
  power: { x: 272, y: 48 },
  multiply: { x: 496, y: 64 },
  armor: { x: 272, y: 176 },
  subtract: { x: 640, y: 112 },
  negative: { x: 784, y: 112 },
  'damage-effect': { x: 944, y: 96 },
  life: { x: 1184, y: 96 },
  zero: { x: 640, y: 320 },
  lte: { x: 944, y: 304 },
  'death-trigger': { x: 1120, y: 304 },
  false: { x: 1120, y: 448 },
  'death-effect': { x: 1328, y: 352 },
  alive: { x: 1568, y: 352 },
};

function cloneGraph(graph: SystemGraph): SystemGraph {
  return {
    nodes: graph.nodes.map((node) => ({
      ...node,
      timelinePorts: node.timelinePorts?.map((port) => ({ ...port })),
      params: node.params.map((param) => ({ ...param })),
    })),
    edges: graph.edges.map((edge) => ({ ...edge })),
  };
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

function evaluateNode(nodeId: string, graph: SystemGraph, cache: Map<string, number | boolean>): number | boolean {
  if (cache.has(nodeId)) {
    return cache.get(nodeId) ?? 0;
  }

  const node = graph.nodes.find((entry) => entry.id === nodeId);
  if (!node) {
    return 0;
  }

  if (node.kind === 'state') {
    const value = node.current ?? 0;
    cache.set(nodeId, value);
    return value;
  }

  if (node.kind === 'constant') {
    const value = parseConstant(node);
    cache.set(nodeId, value);
    return value;
  }

  const inputValues = node.inputs.reduce<Record<string, number | boolean>>((result, input) => {
    const edge = graph.edges.find(
      (entry) => entry.kind === 'value' && entry.target === nodeId && entry.targetHandle === input,
    );

    if (edge) {
      result[input] = evaluateNode(edge.source, graph, cache);
    }

    return result;
  }, {});

  const a = Number(inputValues.a ?? 0);
  const b = Number(inputValues.b ?? 0);
  let value: number | boolean = 0;

  if (node.label === '×') {
    value = a * b;
  } else if (node.label === '−') {
    value = node.inputs.length === 1 ? -a : Math.max(0, a - b);
  } else if (node.label === '≤') {
    value = a <= b;
  }

  cache.set(nodeId, value);
  return value;
}

function applyEffect(
  target: SystemNode,
  amount: number | boolean,
  mode: 'add' | 'set' | 'multiply',
) {
  if (mode === 'set') {
    target.current = amount;
    return;
  }

  const current = Number(target.current ?? 0);
  const numericAmount = Number(amount);

  if (mode === 'multiply') {
    target.current = current * numericAmount;
  } else {
    target.current = current + numericAmount;
  }

  if (typeof target.current === 'number') {
    if (typeof target.min === 'number') {
      target.current = Math.max(target.min, target.current);
    }
    if (typeof target.max === 'number') {
      target.current = Math.min(target.max, target.current);
    }
  }
}

function runTriggeredNode(
  nodeId: string,
  graph: SystemGraph,
  cache: Map<string, number | boolean>,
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
      if (!target) {
        return;
      }

      const mode = readParameter(node, 'mode');
      applyEffect(target, sampledValue, mode === '=' ? 'set' : mode === '×' ? 'multiply' : 'add');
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
    const cache = new Map<string, number | boolean>();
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
  cache: Map<string, number | boolean>,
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
  cache: Map<string, number | boolean>,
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

function runManual(graph: SystemGraph, currentTick: number) {
  const cache = new Map<string, number | boolean>();
  const log: LogEntry[] = [];
  const timelineInstances: TimelineInstance[] = [];

  graph.edges
    .filter((edge) => edge.kind === 'trigger' && edge.source === 'manual')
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
            outputs: monotonicPorts.map((port) => port.port),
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
            outputs: nextPorts.map((port) => port.port),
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
  triggerManual: () =>
    set((state) => {
      const graph = cloneGraph(state.graph);
      const result = runManual(graph, state.currentTick);
      const firstStepLog: LogEntry[] = [];
      const nextTimelineInstances = runTimelineStep(graph, result.timelineInstances, state.currentTick, firstStepLog);

      return {
        graph,
        timelineInstances: [...state.timelineInstances, ...nextTimelineInstances],
        log: [...firstStepLog, ...result.log, ...state.log].slice(0, 12),
      };
    }),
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
