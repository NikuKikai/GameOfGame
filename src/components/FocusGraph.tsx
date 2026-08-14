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
import { useEffect, useMemo, useState } from 'react';
import { getNodePosition, useWorkbenchStore } from '../store/useWorkbenchStore';
import type { EdgeKind, FormalNodeData, SystemEdge, SystemNode } from '../types';
import { FormalNode } from './FormalNode';

const nodeTypes = {
  formalNode: FormalNode,
};

const edgeTypes = {
  semantic: SemanticEdge,
};

const SNAP_GRID: [number, number] = [16, 16];

function edgeLabel(edge: SystemEdge) {
  if (edge.kind === 'value') {
    return 'v';
  }
  if (edge.kind === 'trigger') {
    return 't';
  }
  return '+';
}

function edgeClass(kind: EdgeKind) {
  return `edge-${kind}`;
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
    </>
  );
}

function makeNode(node: SystemNode): Node<FormalNodeData, 'formalNode'> {
  return {
    id: node.id,
    position: getNodePosition(node),
    data: {
      ...node,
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
    label: edge.kind === 'effect' ? effectMode(sourceNode) : edgeLabel(edge),
    type: 'semantic',
    data: { kind: edge.kind },
    markerEnd: { type: MarkerType.ArrowClosed },
  };
}

export function FocusGraph() {
  const graph = useWorkbenchStore((state) => state.graph);
  const selectNode = useWorkbenchStore((state) => state.selectNode);
  const updateEffectMode = useWorkbenchStore((state) => state.updateEffectMode);
  const updateNodePosition = useWorkbenchStore((state) => state.updateNodePosition);
  const [modeMenu, setModeMenu] = useState<{
    nodeId: string;
    x: number;
    y: number;
  } | null>(null);
  const graphData = useMemo(
    () => ({
      nodes: graph.nodes.map(makeNode),
      edges: graph.edges.map((edge) => makeEdge(edge, graph.nodes)),
    }),
    [graph],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState(graphData.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(graphData.edges);

  useEffect(() => {
    setNodes(graphData.nodes);
    setEdges(graphData.edges);
  }, [graphData, setEdges, setNodes]);

  function handleNodesChange(changes: NodeChange[]) {
    onNodesChange(changes);

    changes.forEach((change) => {
      if (change.type === 'position' && change.dragging === false && change.position) {
        updateNodePosition(change.id, change.position);
      }
    });
  }

  return (
    <section className="graphPanel">
      <ReactFlow
        edges={edges}
        edgeTypes={edgeTypes}
        elementsSelectable
        fitView
        fitViewOptions={{ padding: 0.18 }}
        nodes={nodes}
        nodesConnectable={false}
        nodesDraggable
        nodeTypes={nodeTypes}
        onEdgesChange={onEdgesChange}
        onNodeDoubleClick={(_, node) => {
          if (node.id === 'manual') {
            useWorkbenchStore.getState().triggerManual();
          }
        }}
        onNodeClick={(_, node) => selectNode(node.id)}
        onNodeContextMenu={(event, node) => {
          const data = node.data as FormalNodeData;
          if (data.kind !== 'effect') {
            return;
          }

          event.preventDefault();
          selectNode(node.id);
          setModeMenu({ nodeId: node.id, x: event.clientX, y: event.clientY });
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
