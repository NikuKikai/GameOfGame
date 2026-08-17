import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  getBezierPath,
  MarkerType,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getNodePosition, useWorkbenchStore } from '../store/useWorkbenchStore';
import type { EdgeKind, FormalNodeData, RuntimeValue, SystemEdge, SystemNode } from '../types';
import { FormalNode } from './FormalNode';

const nodeTypes = {
  formalNode: FormalNode,
};

const edgeTypes = {
  semantic: SemanticEdge,
};

const SNAP_GRID: [number, number] = [16, 16];

function edgeClass(kind: EdgeKind) {
  return `edge-${kind}`;
}

function edgeColor(kind: EdgeKind) {
  if (kind === 'trigger') {
    return '#e8e2c8';
  }
  if (kind === 'effect') {
    return '#f0a35c';
  }

  return '#5fc4ea';
}

function SemanticEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  label,
  data,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });
  const kind = (data as { kind?: EdgeKind } | undefined)?.kind ?? 'value';

  return (
    <>
      <BaseEdge
        className={`semanticEdge ${edgeClass(kind)}`}
        id={id}
        markerEnd={markerEnd}
        path={edgePath}
      />
      {kind === 'effect' ? (
        <EdgeLabelRenderer>
          <div
            className={`edgeMark ${edgeClass(kind)}`}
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

function isRuntimeObject(value: RuntimeValue | undefined): value is Record<string, RuntimeValue> {
  return Boolean(value) && typeof value === 'object';
}

function numberParam(node: SystemNode, id: string, fallback: number) {
  const value = Number(node.params.find((param) => param.id === id)?.value);

  return Number.isFinite(value) ? value : fallback;
}

function nodeBounds(node: SystemNode) {
  const position = getNodePosition(node);

  return {
    ...position,
    width: numberParam(node, 'width', 80),
    height: numberParam(node, 'height', 48),
  };
}

function containingScopes(node: SystemNode, nodes: SystemNode[]) {
  const bounds = nodeBounds(node);
  const center = {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  };

  return nodes
    .filter((candidate) => candidate.kind === 'scope' && candidate.id !== node.id)
    .filter((scope) => {
      const scopeBounds = nodeBounds(scope);

      return (
        center.x >= scopeBounds.x &&
        center.x <= scopeBounds.x + scopeBounds.width &&
        center.y >= scopeBounds.y &&
        center.y <= scopeBounds.y + scopeBounds.height
      );
    })
    .sort((a, b) => nodeBounds(a).width * nodeBounds(a).height - nodeBounds(b).width * nodeBounds(b).height);
}

function scopeOwnerEdge(node: SystemNode, nodes: SystemNode[], edges: SystemEdge[]) {
  const scope = containingScopes(node, nodes)[0];

  return scope
    ? edges.find((edge) => edge.kind === 'value' && edge.target === scope.id && edge.targetHandle === 'owner')
    : undefined;
}

function resolveStateCurrent(
  node: SystemNode,
  nodes: SystemNode[],
  edges: SystemEdge[],
  visited = new Set<string>(),
): RuntimeValue | undefined {
  if (visited.has(node.id)) {
    return node.current;
  }

  visited.add(node.id);

  const ownerEdge =
    edges.find(
      (edge) => edge.kind === 'value' && edge.target === node.id && edge.targetHandle === 'owner',
    ) ?? scopeOwnerEdge(node, nodes, edges);

  if (!ownerEdge) {
    return node.current;
  }

  const ownerNode = nodes.find((candidate) => candidate.id === ownerEdge.source);
  const ownerValue =
    ownerNode?.kind === 'state'
      ? resolveStateCurrent(ownerNode, nodes, edges, visited)
      : ownerNode?.current;

  if (!isRuntimeObject(ownerValue)) {
    return node.current;
  }

  return ownerValue[node.label] ?? 0;
}

function renderNodeData(node: SystemNode, nodes: SystemNode[], edges: SystemEdge[]): SystemNode {
  if (node.kind === 'scope') {
    const ownerEdge = edges.find(
      (edge) => edge.kind === 'value' && edge.target === node.id && edge.targetHandle === 'owner',
    );
    const ownerNode = ownerEdge ? nodes.find((candidate) => candidate.id === ownerEdge.source) : undefined;

    return {
      ...node,
      displayValue: ownerNode?.label ?? '',
    };
  }

  if (node.kind !== 'state') {
    return node;
  }

  return {
    ...node,
    current: resolveStateCurrent(node, nodes, edges),
  };
}

function makeNode(
  node: SystemNode,
  nodes: SystemNode[],
  edges: SystemEdge[],
  selectedNodeId: string,
): Node<FormalNodeData, 'formalNode'> {
  const dataNode = renderNodeData(node, nodes, edges);

  return {
    id: node.id,
    position: getNodePosition(node),
    selected: node.id === selectedNodeId,
    zIndex: node.kind === 'scope' ? 0 : 1,
    data: {
      ...dataNode,
      nodeId: node.id,
    },
    type: 'formalNode',
  };
}

function effectMode(node: SystemNode | undefined) {
  return node?.params.find((param) => param.id === 'mode')?.value ?? '+';
}

function makeEdge(edge: SystemEdge, nodes: SystemNode[]): Edge {
  const sourceNode = nodes.find((node) => node.id === edge.source);

  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    label: edge.kind === 'effect' ? effectMode(sourceNode) : '',
    type: 'semantic',
    data: { kind: edge.kind },
    markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor(edge.kind) },
  };
}

export function FocusGraph() {
  const graph = useWorkbenchStore((state) => state.graph);
  const selectedNodeId = useWorkbenchStore((state) => state.selectedNodeId);
  const selectNode = useWorkbenchStore((state) => state.selectNode);
  const triggerInteractive = useWorkbenchStore((state) => state.triggerInteractive);
  const updateEffectMode = useWorkbenchStore((state) => state.updateEffectMode);
  const updateNodePosition = useWorkbenchStore((state) => state.updateNodePosition);
  const updateNodePositions = useWorkbenchStore((state) => state.updateNodePositions);
  const [modeMenu, setModeMenu] = useState<{
    nodeId: string;
    x: number;
    y: number;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const interactionClickTimerRef = useRef<number | null>(null);
  const graphData = useMemo(
    () => ({
      nodes: graph.nodes.map((node) => makeNode(node, graph.nodes, graph.edges, selectedNodeId)),
      edges: graph.edges.map((edge) => makeEdge(edge, graph.nodes)),
    }),
    [graph, selectedNodeId],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState(graphData.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(graphData.edges);
  const scopeDragRef = useRef<{
    scopeId: string;
    scopeStart: { x: number; y: number };
    memberStarts: Record<string, { x: number; y: number }>;
  } | null>(null);

  useEffect(() => {
    setNodes(graphData.nodes);
    setEdges(graphData.edges);
  }, [graphData, setEdges, setNodes]);

  function handleNodesChange(changes: NodeChange[]) {
    onNodesChange(changes);

    changes.forEach((change) => {
      if (change.type === 'position' && change.dragging === false && change.position) {
        const changedNode = graph.nodes.find((node) => node.id === change.id);

        if (changedNode?.kind !== 'scope') {
          updateNodePosition(change.id, change.position);
        }
      }
    });
  }

  function beginScopeDrag(node: Node<FormalNodeData, 'formalNode'>) {
    if (node.data.kind !== 'scope') {
      scopeDragRef.current = null;
      return;
    }

    const scopeNode = graph.nodes.find((entry) => entry.id === node.id);
    if (!scopeNode) {
      scopeDragRef.current = null;
      return;
    }

    scopeDragRef.current = {
      scopeId: node.id,
      scopeStart: getNodePosition(scopeNode),
      memberStarts: Object.fromEntries(
        graph.nodes
          .filter((entry) => containingScopes(entry, graph.nodes).some((scope) => scope.id === node.id))
          .map((entry) => [entry.id, getNodePosition(entry)]),
      ),
    };
  }

  function moveScopeMembers(node: Node<FormalNodeData, 'formalNode'>) {
    const drag = scopeDragRef.current;
    if (!drag || drag.scopeId !== node.id) {
      return;
    }

    const delta = {
      x: node.position.x - drag.scopeStart.x,
      y: node.position.y - drag.scopeStart.y,
    };

    setNodes((currentNodes) =>
      currentNodes.map((entry) => {
        const memberStart = drag.memberStarts[entry.id];

        return memberStart
          ? {
              ...entry,
              position: {
                x: memberStart.x + delta.x,
                y: memberStart.y + delta.y,
              },
            }
          : entry;
      }),
    );
  }

  function commitScopeDrag(node: Node<FormalNodeData, 'formalNode'>) {
    const drag = scopeDragRef.current;
    if (!drag || drag.scopeId !== node.id) {
      scopeDragRef.current = null;
      return;
    }

    const delta = {
      x: node.position.x - drag.scopeStart.x,
      y: node.position.y - drag.scopeStart.y,
    };
    const positions: Record<string, { x: number; y: number }> = {
      [node.id]: node.position,
    };

    Object.entries(drag.memberStarts).forEach(([nodeId, position]) => {
      positions[nodeId] = {
        x: position.x + delta.x,
        y: position.y + delta.y,
      };
    });

    updateNodePositions(positions);
    scopeDragRef.current = null;
  }

  function clearInteractionClickTimer() {
    if (interactionClickTimerRef.current !== null) {
      window.clearTimeout(interactionClickTimerRef.current);
      interactionClickTimerRef.current = null;
    }
  }

  function triggerInteractiveNode(node: Node<FormalNodeData, 'formalNode'>) {
    if (node.data.kind !== 'trigger' || node.data.triggerType !== 'interactive') {
      return false;
    }

    triggerInteractive(node.id);
    return true;
  }

  return (
    <section className="graphPanel">
      <ReactFlow
        edges={edges}
        edgeTypes={edgeTypes}
        elementsSelectable={false}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        nodes={nodes}
        nodesConnectable={false}
        nodesDraggable
        nodeTypes={nodeTypes}
        onEdgesChange={onEdgesChange}
        onNodeDoubleClick={(_, node) => {
          suppressClickRef.current = true;
          clearInteractionClickTimer();
          triggerInteractiveNode(node as Node<FormalNodeData, 'formalNode'>);
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 120);
        }}
        onNodeClick={(event, node) => {
          if (suppressClickRef.current || event.detail > 1) {
            return;
          }

          const formalNode = node as Node<FormalNodeData, 'formalNode'>;
          if (formalNode.data.kind === 'trigger' && formalNode.data.triggerType === 'interactive') {
            clearInteractionClickTimer();
            interactionClickTimerRef.current = window.setTimeout(() => {
              triggerInteractiveNode(formalNode);
              interactionClickTimerRef.current = null;
            }, 180);
          }

          selectNode(node.id);
        }}
        onNodeContextMenu={(event, node) => {
          const data = node.data as FormalNodeData;
          if (data.kind !== 'effect') {
            return;
          }

          event.preventDefault();
          selectNode(node.id);
          setModeMenu({ nodeId: node.id, x: event.clientX, y: event.clientY });
        }}
        onNodeDrag={(_, node) => {
          moveScopeMembers(node as Node<FormalNodeData, 'formalNode'>);
        }}
        onNodeDragStart={(_, node) => {
          suppressClickRef.current = true;
          beginScopeDrag(node as Node<FormalNodeData, 'formalNode'>);
        }}
        onNodeDragStop={(_, node) => {
          commitScopeDrag(node as Node<FormalNodeData, 'formalNode'>);
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 120);
        }}
        onNodesChange={handleNodesChange}
        onPaneClick={() => setModeMenu(null)}
        panOnDrag
        snapGrid={SNAP_GRID}
        snapToGrid
        zoomOnDoubleClick={false}
        zoomOnScroll
      >
        <Background color="#2b323a" gap={SNAP_GRID[0]} />
        <Controls showInteractive={false} />
      </ReactFlow>
      {modeMenu ? (
        <div
          className="modeMenu"
          style={{ left: modeMenu.x, top: modeMenu.y }}
          onContextMenu={(event) => event.preventDefault()}
        >
          {(['+', '=', '×'] as const).map((mode) => (
            <button
              className="modeMenuItem"
              key={mode}
              onClick={() => {
                updateEffectMode(modeMenu.nodeId, mode);
                setModeMenu(null);
              }}
              title={`Set effect mode to ${mode}.`}
              type="button"
            >
              {mode}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
