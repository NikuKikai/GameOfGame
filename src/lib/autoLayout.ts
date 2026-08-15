import type { SystemEdge, SystemGraph, SystemNode } from '../types';

export type GraphPosition = {
  x: number;
  y: number;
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

type NodeSize = {
  width: number;
  height: number;
};

function snap(value: number) {
  return Math.round(value / GRID) * GRID;
}

function nodeSize(node: SystemNode): NodeSize {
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

function inputSide(node: SystemNode, port?: string) {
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

function outputSide(node: SystemNode) {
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

  const sourceSide = outputSide(source);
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

export function autoLayoutGraph(graph: SystemGraph): Record<string, GraphPosition> {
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
        x: previousPosition && previous ? previousPosition.x + nodeSize(previous).width + GAP : ORIGIN_X,
        y: ORIGIN_Y + (NODE_SIZE + GAP) * 3,
      };
    });

  return positions;
}
