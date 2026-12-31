import { HIT_SIZE } from "./geometry";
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
type Box = { id: string; l: number; r: number; t: number; b: number };
type Lanes = { from?: Fan; to?: Fan; offset?: number; obstacles?: Box[] };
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
  // Keep reciprocal edges on opposite sides of the same chord.
  const pairs = new Map<string, Edge[]>();
  for (const edge of edges) {
    const key = JSON.stringify([edge.source, edge.target].sort());
    const list = pairs.get(key) ?? [];
    list.push(edge);
    pairs.set(key, list);
  }
  const obstacles = nodes.map(({id, position, measured, width, height}) => ({
    id, l: position.x - 7, t: position.y - 7,
    r: position.x + (measured?.width ?? width ?? 48) + 7,
    b: position.y + (measured?.height ?? height ?? 48) + 7,
  }));
  for (const list of pairs.values()) {
    list.forEach((edge, i) => {
      const lane = lanes.get(edge.id) ?? {};
      lane.offset = (i - (list.length - 1) / 2) * 36 * (edge.source < edge.target ? 1 : -1);
      lane.obstacles = obstacles.filter(box => box.id !== edge.source && box.id !== edge.target);
      lanes.set(edge.id, lane);
    });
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
/** Test a chord against the padded node rectangle by clipping its parameter interval. */
function intersects(a: Point, b: Point, box: Box) {
  if (Math.max(a.x,b.x) < box.l || Math.min(a.x,b.x) > box.r ||
      Math.max(a.y,b.y) < box.t || Math.min(a.y,b.y) > box.b) return false;
  const dx = b.x-a.x, dy = b.y-a.y;
  if (!dx || !dy) return true;
  const x1 = (box.l-a.x)/dx, x2 = (box.r-a.x)/dx;
  const y1 = (box.t-a.y)/dy, y2 = (box.b-a.y)/dy;
  return Math.max(0, Math.min(x1,x2), Math.min(y1,y2)) <=
    Math.min(1, Math.max(x1,x2), Math.max(y1,y2));
}

/** Evaluate a quadratic for label placement and obstacle sampling. */
function quadratic(a: Point, c: Point, b: Point, t: number): Point {
  const u = 1-t;
  return {x:u*u*a.x+2*u*t*c.x+t*t*b.x, y:u*u*a.y+2*u*t*c.y+t*t*b.y};
}

/** Prefer a single gentle arc. Try nearby arcs before resorting to a separate lane. */
function arc(a: Point, b: Point, start: Point, finish: Point, offset: number, boxes: Box[], reverse: boolean) {
  const dx = b.x-a.x, dy = b.y-a.y;
  const length = Math.hypot(dx,dy) || 1;
  const normal = {x:-dy/length, y:dx/length};
  const middle = {x:(a.x+b.x)/2, y:(a.y+b.y)/2};
  const step = Math.min(96, length * 0.32);
  const sign = offset < 0 ? -1 : 1;
  const nearby = boxes.filter(o => o.r >= Math.min(a.x,b.x)-200 && o.l <= Math.max(a.x,b.x)+200 &&
    o.b >= Math.min(a.y,b.y)-200 && o.t <= Math.max(a.y,b.y)+200);
  let best = Infinity, path = "", label = middle;
  /** Count each obstructing node only once, even for a long crossing. */
  function consider(controls: Point[], penalty: number) {
    controls = [start, ...controls, finish];
    const samples = [a];
    let svg = "", previous = a;
    for (const [i,c] of controls.entries()) {
      const next = controls[i+1];
      const end = next ? {x:(c.x+next.x)/2, y:(c.y+next.y)/2} : b;
      svg += " Q"+xy(c)+" "+xy(end);
      for (let j=1; j<=8; j++) samples.push(quadratic(previous,c,end,j/8));
      previous = end;
    }
    let score = penalty;
    for (const box of nearby) {
      for (let i=1; i<samples.length; i++) {
        if (!intersects(samples[i-1],samples[i],box)) continue;
        score += 1000;
        break;
      }
      if (score >= best) return false;
    }
    if (score < best) {
      best = score;
      path = svg;
      label = samples[(samples.length-1)/2];
    }
    return score < 1000;
  }
  if (reverse) {
    const horizontal = Math.abs(start.x-a.x) > Math.abs(start.y-a.y);
    for (const n of [1,-1,1.7,-1.7,2.4,-2.4]) {
      const shift = sign*n*(86+Math.abs(offset));
      const controls = horizontal
        ? [{x:start.x, y:middle.y+shift}, {x:finish.x, y:middle.y+shift}]
        : [{x:middle.x+shift, y:start.y}, {x:middle.x+shift, y:finish.y}];
      if (consider(controls,Math.abs(n)*10)) break;
    }
    return {path,label};
  }
  for (const n of [0,1,-1,2,-2,3,-3]) {
    const bend = offset + n * step * sign;
    if (consider([move(middle,normal,bend)],Math.abs(n)*10)) return {path,label};
  }
  // A blocker near one end may need an earlier bend and a longer clear middle.
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const candidates = new Set<number>();
  for (const box of nearby) {
    if (!intersects(a,b,box)) continue;
    candidates.add((horizontal ? box.t : box.l)-18);
    candidates.add((horizontal ? box.b : box.r)+18);
  }
  const center = horizontal ? middle.y : middle.x;
  const sorted = [...candidates].sort((x,y)=>Math.abs(x-center)-Math.abs(y-center));
  for (const lane of sorted.slice(0,8)) {
    const controls = horizontal ? [{x:a.x,y:lane},{x:b.x,y:lane}] :
      [{x:lane,y:a.y},{x:lane,y:b.y}];
    if (consider(controls,40+Math.abs(lane-center)*0.1)) break;
  }
  return {path,label};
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
  const a = move({ x: p.sourceX, y: p.sourceY }, s, -HIT_SIZE / 2),
    b = move({ x: p.targetX, y: p.targetY }, t, -HIT_SIZE / 2);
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
  const offset = lanes.offset ?? 0;
  const reverse = facing === -1 && forward <= 0 && cross < 96;
  const reach = Math.min(38, dist * 0.14);
  const start = move(a, departure, forward <= 0 ? 48 : Math.min(reach, forward * 0.4));
  const finish = move(end, arrival, approach <= 0 ? 42 : Math.min(reach, Math.max(0,approach-15)*0.4));
  const curve = arc(a, end, start, finish, reverse ? shift + offset / 2 : offset, lanes.obstacles ?? [], reverse);
  const path = "M" + xy(a) + curve.path;
  const {x,y} = curve.label;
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
    tip,
    arrow,
    x,
    y,
  };
}
