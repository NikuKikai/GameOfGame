import type { Edge, Node } from "@xyflow/react";
import type { EdgeProps } from "@xyflow/react";

type Point = { x: number; y: number };
const dirs = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
};
type Fan = { rank: number; across: number; count: number };
type Lanes = { from?: Fan; to?: Fan };
/** Rank incident edges by the opposite endpoint, using live drag positions. */
export function separate(edges: Edge[], nodes: Node[]) {
  const positions = new Map(nodes.map((n) => [n.id, n.position]));
  const lanes = new Map<string, Lanes>();
  for (const side of ["source", "target"] as const) {
    const other = side === "target" ? "source" : "target";
    const groups = new Map<string, Edge[]>();
    for (const edge of edges) {
      const key = JSON.stringify([
        edge[side],
        edge[(side + "Handle") as "sourceHandle" | "targetHandle"],
      ]);
      const group = groups.get(key) ?? [];
      group.push(edge);
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      /** Sort along the actual socket side once its orientation is known. */
      function ordered(axis: "x" | "y") {
        const second = axis === "x" ? "y" : "x";
        return [...group].sort((a, b) => {
          const p = positions.get(a[other]),
            q = positions.get(b[other]);
          if (!p || !q) return 0;
          return (
            p[axis] - q[axis] ||
            p[second] - q[second] ||
            a.id.localeCompare(b.id)
          );
        });
      }
      const across = new Map(ordered("x").map((e, i) => [e.id, i]));
      ordered("y").forEach((e, i) => {
        const entry = lanes.get(e.id) ?? {};
        entry[side === "target" ? "to" : "from"] = {
          across: across.get(e.id)! - (group.length - 1) / 2,
          rank: i - (group.length - 1) / 2,
          count: group.length,
        };
        lanes.set(e.id, entry);
      });
    }
  }
  return edges.map((e) => ({
    ...e,
    data: { ...e.data, lanes: lanes.get(e.id) },
  }));
}
/** Spread tangents across a limited cone so arrowheads converge only at the socket. */
function fan(d: Point, slot?: Fan) {
  const angle = slot
    ? (d.y ? slot.across : slot.rank) * Math.min(0.53, 1.85 / (slot.count - 1))
    : 0;
  return {
    x: d.x * Math.cos(angle) + Math.abs(d.y) * Math.sin(angle),
    y: d.y * Math.cos(angle) + Math.abs(d.x) * Math.sin(angle),
  };
}
/** Advance from a socket along its outward normal. */
function move(p: Point, d: Point, n: number) {
  return { x: p.x + d.x * n, y: p.y + d.y * n };
}
/** Format an SVG coordinate pair. */
function xy(p: Point) {
  return p.x + " " + p.y;
}
/** Round bends without consuming the entire segment on either side. */
function bends(points: Point[]) {
  let path = "";
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i],
      a = points[i - 1],
      b = points[i + 1];
    const u = Math.hypot(a.x - p.x, a.y - p.y),
      v = Math.hypot(b.x - p.x, b.y - p.y);
    if (!u || !v) continue;
    const r = Math.min(34, u * 0.46, v * 0.46);
    path +=
      " L" +
      xy({ x: p.x + ((a.x - p.x) * r) / u, y: p.y + ((a.y - p.y) * r) / u }) +
      " Q" +
      xy(p) +
      " " +
      xy({ x: p.x + ((b.x - p.x) * r) / v, y: p.y + ((b.y - p.y) * r) / v });
  }
  return path;
}
/** Route from socket centers; keep the terminal tangent and arrow on the same axis. */
export function route(
  p: Pick<
    EdgeProps,
    | "sourceX"
    | "sourceY"
    | "targetX"
    | "targetY"
    | "sourcePosition"
    | "targetPosition"
  >,
  lanes: Lanes = {},
) {
  const s = dirs[p.sourcePosition],
    t = dirs[p.targetPosition];
  const a = move({ x: p.sourceX, y: p.sourceY }, s, -6),
    b = move({ x: p.targetX, y: p.targetY }, t, -6);
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dist = Math.hypot(dx, dy);
  const forward = dx * s.x + dy * s.y,
    approach = -dx * t.x - dy * t.y;
  const cross = Math.abs(dx * s.y - dy * s.x);
  const facing = s.x * t.x + s.y * t.y;
  const departure = fan(s, lanes.from),
    arrival = fan(t, lanes.to);
  const end = move(b, arrival, Math.min(15, dist * 0.45 + 4));
  const shift =
    ((t.y ? lanes.to?.across : lanes.to?.rank) ??
      (s.y ? lanes.from?.across : lanes.from?.rank) ??
      0) * 17;
  const extra = Math.abs(shift);

  let path = "M" + xy(a),
    x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2;
  if (facing === -1 && forward < 32 && (cross > 8 || forward <= 0)) {
    const start = move(a, departure, 38 + extra + shift * 0.75),
      finish = move(b, arrival, 38 + extra + shift * 0.75);
    const lane =
      cross < 84 && shift > 0
        ? (s.x ? Math.max(a.y, b.y) : Math.max(a.x, b.x)) + 64 + shift
        : shift +
          (cross < 84
            ? (s.x ? Math.min(a.y, b.y) : Math.min(a.x, b.x)) - 64
            : s.x
              ? y
              : x);
    const m = s.x ? { x: start.x, y: lane } : { x: lane, y: start.y };
    const n = s.x ? { x: finish.x, y: lane } : { x: lane, y: finish.y };
    path += bends([a, start, m, n, finish, end]);
    if (s.x) y = lane;
    else x = lane;
  } else if (facing === 0 && (forward < 20 || approach < 24)) {
    const start = move(
      a,
      departure,
      (forward < 20 ? 44 : forward / 2) + extra + shift * 0.75,
    );
    const finish = move(
      b,
      arrival,
      (approach < 24 ? 44 : approach / 2) + extra + shift * 0.75,
    );
    const turn = s.x
      ? { x: start.x, y: finish.y }
      : { x: finish.x, y: start.y };
    path += bends([a, start, turn, finish, end]);
    x = turn.x;
    y = turn.y;
  } else {
    const reach = Math.min(135, dist * 0.38);
    const c = move(a, departure, Math.min(reach, Math.max(0, forward * 0.46)));
    const d = move(
      end,
      arrival,
      Math.min(reach, Math.max(0, (approach - 15) * 0.46)),
    );

    path += " C" + xy(c) + " " + xy(d) + " " + xy(end);
    x = (a.x + 3 * c.x + 3 * d.x + end.x) / 8;
    y = (a.y + 3 * c.y + 3 * d.y + end.y) / 8;
  }
  const tip = move(b, arrival, 2),
    base = move(b, arrival, Math.min(12, dist * 0.45 + 4)),
    normal = { x: -arrival.y, y: arrival.x };
  const arrow =
    "M" +
    xy(tip) +
    " L" +
    xy(move(base, normal, 4.5)) +
    " L" +
    xy(move(base, normal, -4.5)) +
    " Z";
  return {
    stem: "M" + xy(end) + " L" + xy(tip),
    path: path + " L" + xy(end) + " L" + xy(tip),
    arrow,
    x,
    y,
  };
}
