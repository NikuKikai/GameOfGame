import type { SystemEdge, SystemGraph, SystemNode } from '../types';

export type GraphPosition = {
  x: number;
  y: number;
};

export type GraphLayout = {
  positions: Record<string, GraphPosition>;
  sizes: Record<string, NodeSize>;
};

type Axis = 'horizontal' | 'vertical';

type ChainCandidate = {
  axis: Axis;
  ids: string[];
  anchorIndex: number | null;
};

const GRID = 16;
const GAP = GRID * 5;
const ORIGIN_X = GRID * 2;
const ORIGIN_Y = GRID * 18;
const NODE_SIZE = GRID * 3;
const STATE_WIDTH = GRID * 5;
const SCOPE_PADDING_X = GRID * 4;
const SCOPE_PADDING_TOP = GRID * 4;
const SCOPE_PADDING_BOTTOM = GRID * 3;

type NodeSize = {
  width: number;
  height: number;
};

function snap(value: number) {
  return Math.round(value / GRID) * GRID;
}

function nodeSize(node: SystemNode): NodeSize {
  if (node.kind === 'scope') {
    return {
      width: Math.max(GRID * 9, requireNumberParam(node, 'width')),
      height: Math.max(GRID * 7, requireNumberParam(node, 'height')),
    };
  }

  if (node.kind === 'state' || node.kind === 'register') {
    return { width: STATE_WIDTH, height: NODE_SIZE };
  }

  if (node.triggerType === 'timeline') {
    return {
      width: Math.max(3, (node.timelinePorts?.length ?? 1) + 2) * GRID,
      height: NODE_SIZE,
    };
  }

  return { width: NODE_SIZE, height: NODE_SIZE };
}

function requireNumberParam(node: SystemNode, id: string) {
  const value = Number(node.params.find((param) => param.id === id)?.value);

  if (!Number.isFinite(value)) {
    throw new Error(`autoLayout: node "${node.id}" is missing numeric "${id}".`);
  }

  return value;
}

function currentPosition(node: SystemNode): GraphPosition {
  return {
    x: requireNumberParam(node, 'x'),
    y: requireNumberParam(node, 'y'),
  };
}

function inputSide(node: SystemNode, port?: string) {
  if (port === '__top') {
    return 'top';
  }

  if (node.kind === 'state' && port === 'owner') {
    return 'top';
  }
  if (node.kind === 'register' && port === 'trigger') {
    return 'top';
  }
  if (node.kind === 'effect' && port === 'trigger') {
    return 'top';
  }
  if (node.kind === 'trigger' && node.triggerType === 'timeline' && port === 'trigger') {
    return 'top';
  }

  return 'left';
}

function outputSide(node: SystemNode, port?: string) {
  if (port === '__bottom') {
    return 'bottom';
  }

  if (node.kind === 'trigger') {
    return 'bottom';
  }

  return 'right';
}

function edgeAxis(edge: SystemEdge, nodeById: Map<string, SystemNode>): Axis | null {
  const source = nodeById.get(edge.source);
  const target = nodeById.get(edge.target);

  if (!source || !target) {
    return null;
  }

  const sourceSide = outputSide(source, edge.sourceHandle);
  const targetSide = inputSide(target, edge.targetHandle);

  if (sourceSide === 'right' && targetSide === 'left') {
    return 'horizontal';
  }
  if (sourceSide === 'bottom' && targetSide === 'top') {
    return 'vertical';
  }

  return null;
}

function nodeRank(node: SystemNode) {
  if (node.kind === 'state' || node.kind === 'register') {
    return 5;
  }
  if (node.kind === 'operator') {
    return 4;
  }
  if (node.kind === 'effect') {
    return 3;
  }
  if (node.kind === 'trigger') {
    return 2;
  }
  if (node.kind === 'constant') {
    return 1;
  }

  return 0;
}

function candidateScore(candidate: ChainCandidate, nodeById: Map<string, SystemNode>) {
  const unplacedLength = candidate.anchorIndex === null ? candidate.ids.length : candidate.ids.length - 1;
  const rank = candidate.ids.reduce((score, id) => score + nodeRank(nodeById.get(id) as SystemNode), 0);
  const axisBonus = candidate.axis === 'horizontal' ? 10 : 0;

  return unplacedLength * 1000 + rank * 10 + axisBonus;
}

function axisEdges(axis: Axis, graph: SystemGraph, nodeById: Map<string, SystemNode>) {
  return graph.edges.filter((edge) => edgeAxis(edge, nodeById) === axis);
}

function pathsFrom(
  id: string,
  edges: SystemEdge[],
  visiting = new Set<string>(),
): string[][] {
  if (visiting.has(id)) {
    return [[id]];
  }

  const nextVisiting = new Set(visiting);
  nextVisiting.add(id);

  const nextEdges = edges.filter((edge) => edge.source === id);
  if (nextEdges.length === 0) {
    return [[id]];
  }

  return nextEdges.flatMap((edge) =>
    pathsFrom(edge.target, edges, nextVisiting).map((path) => [id, ...path]),
  );
}

function allAxisPaths(axis: Axis, graph: SystemGraph, nodeById: Map<string, SystemNode>) {
  const edges = axisEdges(axis, graph, nodeById);
  const targets = new Set(edges.map((edge) => edge.target));
  const starts = graph.nodes
    .map((node) => node.id)
    .filter((id) => edges.some((edge) => edge.source === id) && !targets.has(id));
  const fallbackStarts = starts.length > 0 ? starts : graph.nodes.map((node) => node.id);

  return fallbackStarts.flatMap((id) => pathsFrom(id, edges)).filter((path) => path.length > 1);
}

function candidatesFromPath(axis: Axis, path: string[], placed: Set<string>): ChainCandidate[] {
  const candidates: ChainCandidate[] = [];
  const placedIndexes = path
    .map((id, index) => (placed.has(id) ? index : -1))
    .filter((index) => index >= 0);

  if (placedIndexes.length === 0) {
    candidates.push({ axis, ids: path, anchorIndex: null });
    return candidates;
  }

  placedIndexes.forEach((index) => {
    let start = index;
    while (start > 0 && !placed.has(path[start - 1])) {
      start -= 1;
    }

    if (start < index) {
      candidates.push({ axis, ids: path.slice(start, index + 1), anchorIndex: index - start });
    }

    let end = index;
    while (end < path.length - 1 && !placed.has(path[end + 1])) {
      end += 1;
    }

    if (end > index) {
      candidates.push({ axis, ids: path.slice(index, end + 1), anchorIndex: 0 });
    }
  });

  return candidates;
}

function nextCandidate(
  graph: SystemGraph,
  placed: Set<string>,
  nodeById: Map<string, SystemNode>,
) {
  const candidates = (['horizontal', 'vertical'] as const)
    .flatMap((axis) => allAxisPaths(axis, graph, nodeById).flatMap((path) => candidatesFromPath(axis, path, placed)))
    .filter((candidate) => candidate.ids.some((id) => !placed.has(id)));

  return candidates.sort((a, b) => {
    const score = candidateScore(b, nodeById) - candidateScore(a, nodeById);
    return score !== 0 ? score : a.ids.join('|').localeCompare(b.ids.join('|'));
  })[0];
}

function rectanglesOverlap(
  aPosition: GraphPosition,
  aSize: NodeSize,
  bPosition: GraphPosition,
  bSize: NodeSize,
) {
  return (
    aPosition.x < bPosition.x + bSize.width &&
    aPosition.x + aSize.width > bPosition.x &&
    aPosition.y < bPosition.y + bSize.height &&
    aPosition.y + aSize.height > bPosition.y
  );
}

function hasCollision(
  id: string,
  position: GraphPosition,
  positions: Record<string, GraphPosition>,
  nodeById: Map<string, SystemNode>,
) {
  const node = nodeById.get(id);

  if (!node) {
    return false;
  }

  const size = nodeSize(node);
  return Object.entries(positions).some(([placedId, placedPosition]) => {
    const placedNode = nodeById.get(placedId);
    return placedNode ? rectanglesOverlap(position, size, placedPosition, nodeSize(placedNode)) : false;
  });
}

function resolveCollision(
  id: string,
  position: GraphPosition,
  axis: Axis,
  positions: Record<string, GraphPosition>,
  nodeById: Map<string, SystemNode>,
) {
  const resolved = { ...position };
  const size = nodeSize(nodeById.get(id) as SystemNode);

  while (hasCollision(id, resolved, positions, nodeById)) {
    if (axis === 'horizontal') {
      resolved.y += size.height + GAP;
    } else {
      resolved.x += size.width + GAP;
    }
  }

  return resolved;
}

function advance(
  from: GraphPosition,
  fromId: string,
  axis: Axis,
  direction: 1 | -1,
  nodeById: Map<string, SystemNode>,
) {
  const size = nodeSize(nodeById.get(fromId) as SystemNode);

  if (axis === 'horizontal') {
    return {
      x: from.x + direction * (size.width + GAP),
      y: from.y,
    };
  }

  return {
    x: from.x,
    y: from.y + direction * (size.height + GAP),
  };
}

function linePosition(
  ids: string[],
  index: number,
  anchorIndex: number,
  anchorPosition: GraphPosition,
  axis: Axis,
  nodeById: Map<string, SystemNode>,
) {
  let position = { ...anchorPosition };

  if (index > anchorIndex) {
    for (let step = anchorIndex; step < index; step += 1) {
      position = advance(position, ids[step], axis, 1, nodeById);
    }
  }

  if (index < anchorIndex) {
    for (let step = anchorIndex - 1; step >= index; step -= 1) {
      const size = nodeSize(nodeById.get(ids[step]) as SystemNode);
      position =
        axis === 'horizontal'
          ? { x: position.x - size.width - GAP, y: position.y }
          : { x: position.x, y: position.y - size.height - GAP };
    }
  }

  return position;
}

function basePosition(
  candidate: ChainCandidate,
  index: number,
  positions: Record<string, GraphPosition>,
  nodeById: Map<string, SystemNode>,
  externalAnchor?: { index: number; position: GraphPosition },
) {
  if (candidate.anchorIndex !== null) {
    return linePosition(
      candidate.ids,
      index,
      candidate.anchorIndex,
      positions[candidate.ids[candidate.anchorIndex]],
      candidate.axis,
      nodeById,
    );
  }

  if (externalAnchor) {
    return linePosition(candidate.ids, index, externalAnchor.index, externalAnchor.position, candidate.axis, nodeById);
  }

  return linePosition(candidate.ids, index, 0, { x: ORIGIN_X, y: ORIGIN_Y }, candidate.axis, nodeById);
}

function branchOffset(
  candidate: ChainCandidate,
  id: string,
  position: GraphPosition,
  nodeById: Map<string, SystemNode>,
) {
  if (candidate.anchorIndex === null || candidate.axis === 'vertical') {
    return position;
  }

  if (candidate.anchorIndex === candidate.ids.length - 1) {
    const size = nodeSize(nodeById.get(id) as SystemNode);

    return {
      ...position,
      y: position.y + size.height + GAP,
    };
  }

  return position;
}

function desiredByEdge(
  edge: SystemEdge,
  nodeId: string,
  positions: Record<string, GraphPosition>,
  nodeById: Map<string, SystemNode>,
) {
  const axis = edgeAxis(edge, nodeById);
  const sourcePosition = positions[edge.source];
  const targetPosition = positions[edge.target];

  if (edge.target === nodeId && sourcePosition) {
    return axis ? advance(sourcePosition, edge.source, axis, 1, nodeById) : undefined;
  }

  if (edge.source === nodeId && targetPosition) {
    const size = nodeSize(nodeById.get(nodeId) as SystemNode);

    if (axis === 'horizontal') {
      return { x: targetPosition.x - size.width - GAP, y: targetPosition.y };
    }
    if (axis === 'vertical') {
      return { x: targetPosition.x, y: targetPosition.y - size.height - GAP };
    }
  }

  return undefined;
}

function externalAnchor(
  candidate: ChainCandidate,
  graph: SystemGraph,
  positions: Record<string, GraphPosition>,
  placed: Set<string>,
  nodeById: Map<string, SystemNode>,
) {
  if (candidate.anchorIndex !== null) {
    return undefined;
  }

  for (const [index, id] of candidate.ids.entries()) {
    const edge = graph.edges.find(
      (entry) =>
        (entry.source === id && placed.has(entry.target)) ||
        (entry.target === id && placed.has(entry.source)),
    );
    const position = edge ? desiredByEdge(edge, id, positions, nodeById) : undefined;

    if (position) {
      return { index, position };
    }
  }

  return undefined;
}

function placeCandidate(
  candidate: ChainCandidate,
  graph: SystemGraph,
  nodeById: Map<string, SystemNode>,
  positions: Record<string, GraphPosition>,
  placed: Set<string>,
) {
  const attachedPosition = externalAnchor(candidate, graph, positions, placed, nodeById);

  candidate.ids.forEach((id, index) => {
    if (placed.has(id)) {
      return;
    }

    const rawPosition = basePosition(candidate, index, positions, nodeById, attachedPosition);
    const offsetPosition = branchOffset(candidate, id, rawPosition, nodeById);
    const position = resolveCollision(
      id,
      {
        x: snap(offsetPosition.x),
        y: snap(offsetPosition.y),
      },
      candidate.axis,
      positions,
      nodeById,
    );

    positions[id] = position;
    placed.add(id);
  });
}

function autoLayoutFlatGraph(graph: SystemGraph, origin: GraphPosition = { x: ORIGIN_X, y: ORIGIN_Y }): Record<string, GraphPosition> {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const positions: Record<string, GraphPosition> = {};
  const placed = new Set<string>();
  let candidate = nextCandidate(graph, placed, nodeById);

  while (candidate) {
    placeCandidate(candidate, graph, nodeById, positions, placed);
    candidate = nextCandidate(graph, placed, nodeById);
  }

  graph.nodes
    .filter((node) => !placed.has(node.id))
    .forEach((node, index) => {
      const previous = graph.nodes.filter((entry) => !placed.has(entry.id)).at(index - 1);
      const previousPosition = previous ? positions[previous.id] : undefined;
      positions[node.id] = {
        x: previousPosition && previous ? previousPosition.x + nodeSize(previous).width + GAP : origin.x,
        y: origin.y + (NODE_SIZE + GAP) * 3,
      };
    });

  const minX = Math.min(...Object.values(positions).map((position) => position.x), origin.x);
  const minY = Math.min(...Object.values(positions).map((position) => position.y), origin.y);

  Object.entries(positions).forEach(([id, position]) => {
    positions[id] = {
      x: snap(position.x - minX + origin.x),
      y: snap(position.y - minY + origin.y),
    };
  });

  return positions;
}

function containsNode(scope: SystemNode, node: SystemNode) {
  const scopePosition = currentPosition(scope);
  const scopeSize = nodeSize(scope);
  const nodePosition = currentPosition(node);
  const size = nodeSize(node);
  const center = {
    x: nodePosition.x + size.width / 2,
    y: nodePosition.y + size.height / 2,
  };

  return (
    node.id !== scope.id &&
    center.x >= scopePosition.x &&
    center.x <= scopePosition.x + scopeSize.width &&
    center.y >= scopePosition.y &&
    center.y <= scopePosition.y + scopeSize.height
  );
}

function directScopeId(node: SystemNode, scopes: SystemNode[]) {
  const containingScopes = scopes
    .filter((scope) => containsNode(scope, node))
    .sort((a, b) => nodeSize(a).width * nodeSize(a).height - nodeSize(b).width * nodeSize(b).height);

  return containingScopes[0]?.id ?? null;
}

function boundsOf(ids: string[], positions: Record<string, GraphPosition>, sizes: Record<string, NodeSize>) {
  const bounds = ids.reduce(
    (result, id) => {
      const position = positions[id];
      const size = sizes[id];

      if (!position || !size) {
        return result;
      }

      return {
        minX: Math.min(result.minX, position.x),
        minY: Math.min(result.minY, position.y),
        maxX: Math.max(result.maxX, position.x + size.width),
        maxY: Math.max(result.maxY, position.y + size.height),
      };
    },
    { minX: Number.POSITIVE_INFINITY, minY: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, maxY: Number.NEGATIVE_INFINITY },
  );

  if (!Number.isFinite(bounds.minX)) {
    return { minX: ORIGIN_X, minY: ORIGIN_Y, maxX: ORIGIN_X, maxY: ORIGIN_Y };
  }

  return bounds;
}

function moveSubtree(
  scopeId: string,
  delta: GraphPosition,
  childScopeIds: Map<string, string[]>,
  childNodeIds: Map<string | null, string[]>,
  positions: Record<string, GraphPosition>,
) {
  positions[scopeId] = {
    x: positions[scopeId].x + delta.x,
    y: positions[scopeId].y + delta.y,
  };

  childNodeIds.get(scopeId)?.forEach((nodeId) => {
    if (!positions[nodeId]) {
      return;
    }

    positions[nodeId] = {
      x: positions[nodeId].x + delta.x,
      y: positions[nodeId].y + delta.y,
    };
  });
  childScopeIds.get(scopeId)?.forEach((childId) => moveSubtree(childId, delta, childScopeIds, childNodeIds, positions));
}

function scopedSubgraph(graph: SystemGraph, ids: Set<string>): SystemGraph {
  return {
    nodes: graph.nodes.filter((node) => ids.has(node.id)),
    edges: graph.edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target)),
  };
}

function withComputedSizes(graph: SystemGraph, sizes: Record<string, NodeSize>): SystemGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      const size = sizes[node.id];

      return node.kind === 'scope' && size
        ? {
            ...node,
            params: [
              ...node.params.filter((param) => param.id !== 'width' && param.id !== 'height'),
              { id: 'width', label: 'width', value: String(size.width), editable: false },
              { id: 'height', label: 'height', value: String(size.height), editable: false },
            ],
          }
        : node;
    }),
  };
}

function topLevelUnitId(
  nodeId: string,
  ownerScopeByNode: Map<string, string | null>,
  parentScopeByScope: Map<string, string | null>,
) {
  let unitId = ownerScopeByNode.get(nodeId) ?? nodeId;

  while (unitId && parentScopeByScope.get(unitId)) {
    unitId = parentScopeByScope.get(unitId) as string;
  }

  return unitId;
}

function portPoint(
  node: SystemNode,
  position: GraphPosition,
  port: string | undefined,
  isOutput: boolean,
) {
  const size = nodeSize(node);
  const side = isOutput ? outputSide(node, port) : inputSide(node, port);

  if (side === 'top') {
    return { x: position.x + size.width / 2, y: position.y };
  }
  if (side === 'bottom') {
    return { x: position.x + size.width / 2, y: position.y + size.height };
  }
  if (side === 'left') {
    return { x: position.x, y: position.y + size.height / 2 };
  }

  return { x: position.x + size.width, y: position.y + size.height / 2 };
}

function moveTopLevelUnit(
  unitId: string,
  delta: GraphPosition,
  nodeById: Map<string, SystemNode>,
  childScopeIds: Map<string, string[]>,
  childNodeIds: Map<string | null, string[]>,
  positions: Record<string, GraphPosition>,
) {
  if (delta.x === 0 && delta.y === 0) {
    return;
  }

  if (nodeById.get(unitId)?.kind === 'scope') {
    moveSubtree(unitId, delta, childScopeIds, childNodeIds, positions);
    return;
  }

  positions[unitId] = {
    x: positions[unitId].x + delta.x,
    y: positions[unitId].y + delta.y,
  };
}

function alignTopLevelPorts(
  graph: SystemGraph,
  topLevelIds: Set<string>,
  ownerScopeByNode: Map<string, string | null>,
  parentScopeByScope: Map<string, string | null>,
  childScopeIds: Map<string, string[]>,
  childNodeIds: Map<string | null, string[]>,
  positions: Record<string, GraphPosition>,
) {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));

  graph.edges.forEach((edge) => {
    const sourceUnitId = topLevelUnitId(edge.source, ownerScopeByNode, parentScopeByScope);
    const targetUnitId = topLevelUnitId(edge.target, ownerScopeByNode, parentScopeByScope);

    if (
      !sourceUnitId ||
      !targetUnitId ||
      sourceUnitId === targetUnitId ||
      !topLevelIds.has(sourceUnitId) ||
      !topLevelIds.has(targetUnitId)
    ) {
      return;
    }

    const sourceNode = nodeById.get(edge.source);
    const targetNode = nodeById.get(edge.target);
    if (!sourceNode || !targetNode || !positions[edge.source] || !positions[edge.target]) {
      return;
    }

    const sourcePoint = portPoint(sourceNode, positions[edge.source], edge.sourceHandle, true);
    const targetPoint = portPoint(targetNode, positions[edge.target], edge.targetHandle, false);
    const axis = edgeAxis(edge, nodeById);

    if (axis === 'horizontal') {
      moveTopLevelUnit(targetUnitId, { x: 0, y: snap(sourcePoint.y - targetPoint.y) }, nodeById, childScopeIds, childNodeIds, positions);
    }
    if (axis === 'vertical') {
      moveTopLevelUnit(targetUnitId, { x: snap(sourcePoint.x - targetPoint.x), y: 0 }, nodeById, childScopeIds, childNodeIds, positions);
    }
  });
}

function normalizeLayoutPositions(positions: Record<string, GraphPosition>) {
  const values = Object.values(positions);
  const minX = Math.min(...values.map((position) => position.x));
  const minY = Math.min(...values.map((position) => position.y));
  const delta = {
    x: snap(ORIGIN_X - minX),
    y: snap(ORIGIN_Y - minY),
  };

  Object.entries(positions).forEach(([id, position]) => {
    positions[id] = {
      x: position.x + delta.x,
      y: position.y + delta.y,
    };
  });
}

function collapsedTopLevelGraph(
  graph: SystemGraph,
  topLevelIds: Set<string>,
  ownerScopeByNode: Map<string, string | null>,
  parentScopeByScope: Map<string, string | null>,
  sizes: Record<string, NodeSize>,
): SystemGraph {
  const topLevelNodes = graph.nodes.filter((node) => topLevelIds.has(node.id));
  const edgeKeys = new Set<string>();
  const edges: SystemEdge[] = [];

  graph.edges.forEach((edge) => {
    const source = topLevelUnitId(edge.source, ownerScopeByNode, parentScopeByScope);
    const target = topLevelUnitId(edge.target, ownerScopeByNode, parentScopeByScope);
    const originalSource = graph.nodes.find((node) => node.id === edge.source);
    const originalTarget = graph.nodes.find((node) => node.id === edge.target);

    if (!source || !target || source === target || !topLevelIds.has(source) || !topLevelIds.has(target)) {
      return;
    }

    const key = `${source}->${target}:${edge.kind}:${edge.sourceHandle ?? ''}:${edge.targetHandle ?? ''}`;
    if (edgeKeys.has(key)) {
      return;
    }

    edgeKeys.add(key);
    edges.push({
      ...edge,
      id: `collapsed-${edge.id}`,
      source,
      sourceHandle:
        originalSource && outputSide(originalSource, edge.sourceHandle) === 'bottom'
          ? '__bottom'
          : edge.sourceHandle,
      target,
      targetHandle:
        originalTarget && inputSide(originalTarget, edge.targetHandle) === 'top'
          ? '__top'
          : edge.targetHandle,
    });
  });

  return withComputedSizes({ nodes: topLevelNodes, edges }, sizes);
}

export function autoLayoutGraphLayout(graph: SystemGraph): GraphLayout {
  const scopes = graph.nodes.filter((node) => node.kind === 'scope');
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const ownerScopeByNode = new Map(
    graph.nodes
      .filter((node) => node.kind !== 'scope')
      .map((node) => [node.id, directScopeId(node, scopes)]),
  );
  const parentScopeByScope = new Map(scopes.map((scope) => [scope.id, directScopeId(scope, scopes)]));
  const childScopeIds = new Map<string | null, string[]>();
  const childNodeIds = new Map<string | null, string[]>();
  const positions: Record<string, GraphPosition> = {};
  const sizes: Record<string, NodeSize> = Object.fromEntries(graph.nodes.map((node) => [node.id, nodeSize(node)]));

  parentScopeByScope.forEach((parentId, scopeId) => {
    childScopeIds.set(parentId, [...(childScopeIds.get(parentId) ?? []), scopeId]);
  });
  ownerScopeByNode.forEach((scopeId, nodeId) => {
    childNodeIds.set(scopeId, [...(childNodeIds.get(scopeId) ?? []), nodeId]);
  });

  function layoutScope(scopeId: string) {
    childScopeIds.get(scopeId)?.forEach(layoutScope);

    const directIds = new Set([...(childNodeIds.get(scopeId) ?? []), ...(childScopeIds.get(scopeId) ?? [])]);
    const localPositions = autoLayoutFlatGraph(withComputedSizes(scopedSubgraph(graph, directIds), sizes), {
      x: SCOPE_PADDING_X,
      y: SCOPE_PADDING_TOP,
    });

    directIds.forEach((id) => {
      const previousPosition = positions[id] ?? localPositions[id] ?? { x: SCOPE_PADDING_X, y: SCOPE_PADDING_TOP };
      const nextPosition = localPositions[id] ?? previousPosition;
      const delta = {
        x: nextPosition.x - previousPosition.x,
        y: nextPosition.y - previousPosition.y,
      };

      if (nodeById.get(id)?.kind === 'scope' && positions[id]) {
        moveSubtree(id, delta, childScopeIds as Map<string, string[]>, childNodeIds, positions);
      } else {
        positions[id] = nextPosition;
      }
    });

    const containedIds = [...directIds].filter((id) => positions[id]);
    const bounds = boundsOf(containedIds, positions, sizes);
    const offset = {
      x: SCOPE_PADDING_X - bounds.minX,
      y: SCOPE_PADDING_TOP - bounds.minY,
    };

    containedIds.forEach((id) => {
      if (nodeById.get(id)?.kind === 'scope') {
        moveSubtree(id, offset, childScopeIds as Map<string, string[]>, childNodeIds, positions);
      } else {
        positions[id] = {
          x: positions[id].x + offset.x,
          y: positions[id].y + offset.y,
        };
      }
    });

    const normalizedBounds = boundsOf(containedIds, positions, sizes);
    positions[scopeId] = { x: 0, y: 0 };
    sizes[scopeId] = {
      width: snap(normalizedBounds.maxX + SCOPE_PADDING_X),
      height: snap(normalizedBounds.maxY + SCOPE_PADDING_BOTTOM),
    };
  }

  childScopeIds.get(null)?.forEach(layoutScope);

  const topLevelIds = new Set([...(childNodeIds.get(null) ?? []), ...(childScopeIds.get(null) ?? [])]);
  const topLevelGraph = collapsedTopLevelGraph(
    graph,
    topLevelIds,
    ownerScopeByNode,
    parentScopeByScope,
    sizes,
  );
  const topLevelPositions = autoLayoutFlatGraph(topLevelGraph, { x: ORIGIN_X, y: ORIGIN_Y });

  topLevelIds.forEach((id) => {
    const previousPosition = positions[id] ?? { x: 0, y: 0 };
    const nextPosition = topLevelPositions[id] ?? previousPosition;
    const delta = {
      x: nextPosition.x - previousPosition.x,
      y: nextPosition.y - previousPosition.y,
    };

    if (nodeById.get(id)?.kind === 'scope' && positions[id]) {
      moveSubtree(id, delta, childScopeIds as Map<string, string[]>, childNodeIds, positions);
    } else {
      positions[id] = nextPosition;
    }
  });

  alignTopLevelPorts(
    graph,
    topLevelIds,
    ownerScopeByNode,
    parentScopeByScope,
    childScopeIds as Map<string, string[]>,
    childNodeIds,
    positions,
  );
  normalizeLayoutPositions(positions);

  return { positions, sizes };
}

export function autoLayoutGraph(graph: SystemGraph): Record<string, GraphPosition> {
  return autoLayoutGraphLayout(graph).positions;
}
