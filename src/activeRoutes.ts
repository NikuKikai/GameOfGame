import { mode, type Graph, type Layer, type Wire } from "./model";

/** Trace potential execution first, then pull only values needed by those operations. */
export function activeRoutes(graph: Graph, layer: Layer, received = new Set<string>()) {
  const disabled = new Set(layer.off);
  const active = new Set<string>();
  const kinds = new Map(graph.blocks.map(b => [b.id, b.k]));
  const outgoing = new Map<string, Wire[]>();
  const incoming = new Map<string, Wire[]>();
  const queue: [string, string, boolean?][] = [];
  const seen = new Set<string>();
  for (const b of graph.blocks) if (b.k === "input") queue.push([b.id, "执行"]);
  for (const w of graph.wires) {
    if (disabled.has(w.id)) continue;
    const kind = mode(w.out);
    const push = kind === "trigger" || kind === "pulse" || kind === "effect";
    const map = push ? outgoing : incoming;
    const id = push ? w.a : w.b;
    const list = map.get(id) ?? [];
    list.push(w);
    map.set(id, list);
    // A local connection can also be entered by another actor.
    if (w.local) {
      active.add(w.id);
      queue.push(push ? [w.b, w.port] : [w.a, "read"]);
    }
  }
  for (const [id, port, remote = false] of queue) {
    const key = JSON.stringify([id, port, remote]);
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = kinds.get(id);
    const read = port === "read";
    const cancel = kind === "timer" && port === "解除";
    // Reading an existing timer must not activate its duration, writes or expiry.
    for (const wire of incoming.get(id) ?? []) {
      if (read && (kind === "register" || kind === "space")) continue;
      if (kind === "timer" && (read || cancel) && wire.port !== "索引") continue;
      if (kind === "timeline" && port === "停止") continue;
      active.add(wire.id);
      if (remote) received.add(wire.id);
      queue.push([wire.a, "read", remote]);
    }
    if (read || (kind === "timeline" && port === "停止")) continue;
    for (const wire of outgoing.get(id) ?? []) {
      if (kind === "timer" && cancel !== (wire.out === "解除完成")) continue;
      active.add(wire.id);
      const next = kind === "target" || (kind === "space" && wire.out === "命中") || (remote && kind !== "source");
      if (next) received.add(wire.id);
      queue.push([wire.b, wire.port, next]);
    }
  }
  return active;
}

export type IdView = "all" | "use" | "receive";
export type Projection = {
  wires: Set<string>;
  bodies: Set<string>;
  ports: Set<string>;
};

/** Keep the input and output sides distinct even when they share a label. */
export function pinKey(id: string, side: "input" | "output", name: string) {
  return JSON.stringify([id, side, name]);
}

/** Materialize legacy example defaults once. Subsequent edits never infer permissions. */
export function preparePermissions(graph: Graph) {
  if (graph.permissions === "explicit") return graph;
  const received = new Set<string>();
  const used = graph.layers.map(layer => activeRoutes(graph,layer,received));
  const local = graph.wires.filter(w => w.local);
  graph.layers.forEach((layer,i) => {
    const blocked = new Set(layer.receiveOff);
    for (const w of local) {
      if (layer.off.includes(w.id)) blocked.add(w.id);
      if (received.has(w.id)) used[i].add(w.id);
    }
    layer.off = graph.wires.filter(w => !used[i].has(w.id)).map(w => w.id);
    layer.receiveOff = graph.wires.filter(w => !received.has(w.id) || blocked.has(w.id)).map(w => w.id);
  });
  for (const w of local) delete w.local;
  graph.permissions = "explicit";
  return graph;
}

/** Project each permission independently, even on disconnected wires. */
export function idViews(graph: Graph, selected: Layer) {
  const kinds = new Map(graph.blocks.map(b => [b.id,b.k]));
  /** Scalar state reads expose the value. Timers still distinguish inspection from activation. */
  function project(off: string[] = []): Projection {
    const blocked = new Set(off);
    const view: Projection = { wires:new Set(), ports:new Set(), bodies:new Set() };
    for (const w of graph.wires) {
      if (blocked.has(w.id)) continue;
      view.wires.add(w.id);
      view.ports.add(pinKey(w.a,"output",w.out));
      view.ports.add(pinKey(w.b,"input",w.port));
      if (kinds.get(w.a)!=="timer") view.bodies.add(w.a);
      if (!["timer","state","reference"].includes(kinds.get(w.b)!) ||
          ["trigger","pulse","effect"].includes(mode(w.out))) view.bodies.add(w.b);
    }
    return view;
  }
  return {use:project(selected.off),receive:project(selected.receiveOff)};
}

/** Derive focus without changing the graph or making inactive paths uneditable. */
export function emphasis(views: ReturnType<typeof idViews> | null, view: IdView,
  group: keyof Projection, key: string) {
  if (!views) return 1;
  const own = views.use[group].has(key), external = views.receive[group].has(key);
  if ((own && view !== "receive") || (external && view !== "use")) return 1;
  return own || external ? 0.35 : 0.1;
}
