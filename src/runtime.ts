import { defaultLimits,rangeIndex,rangePort,mode, validate, type Graph, type Unit, type Block, type Wire } from "./model";
type EventKey = { id: number };
export type Context = {
  eventKey: EventKey;
  id: number;
  parent?: Context;
  source: number;
  target: number;
  current: number;
  count: number;
  payload: number;
  fork?: Context;
  counts: Record<string, number>;
};
export type Passage = {
  wire: string;
  actor: number;
  event: number;
  source: number;
  depth: number;
  frame: number;
};
type Job = {
  at: number;
  node: string;
  actor: number;
  c: Context;
  run: () => void;
};
export type Space = (units: Unit[], origin: Unit, radius: number) => number[];
/** Select opponents in the one-dimensional demonstration world. */
export const space: Space = (units, o, r) =>
  units
    .filter((u) => u.team !== o.team && Math.abs(u.position - o.position) <= r)
    .map((u) => u.id);
/** Execute a graph independently of layout and UI selection. */
export class Engine {
  frame = 0;
  serial = 0;
  state = new Map<string, Map<number, number>>();
  timers = new Map<string, Map<number, Job>>();
  snapshots = new Map<string, WeakMap<EventKey, number>>();
  passages: Passage[] = [];
  depth = 0;
  joins = new WeakMap<Context, Map<string, string[]>>();
  jobs: Job[] = [];
  log: { frame: number; c: Context; node: string; text: string }[] = [];
  budget = 0;
  /** Validate once before running a new world. */
  constructor(
    public g: Graph,
    public query: Space = space,
  ) {
    validate(g);
    for (const b of g.blocks) {
      if (b.k === "state")
        this.state.set(
          b.id,
          new Map(g.units.map((u) => [u.id, this.param(b, u.id)])),
        );
      if (b.k === "timer") this.timers.set(b.id, new Map());
      if (b.k === "register" || b.k === "tap") this.snapshots.set(b.id, new WeakMap());
    }
  }
  /** Add an instance without resetting other dictionaries, active timers or the frame clock. */
  addUnit(unit: Unit) {
    const next={...this.g, units:[...this.g.units,unit]};
    validate(next);
    this.g.units=next.units;
    for(const b of next.blocks) if(b.k==="state") this.dictionary(b.id).set(unit.id,this.param(b,unit.id));
  }
  /** Return the same dictionary for every reference to a state. */
  dictionary(id: string) {
    const b = this.block(id);
    const table = this.state.get(b.k === "reference" ? b.ref! : id);
    if (!table) throw Error("未知状态 " + id);
    return table;
  }
  /** Resolve an index from this event's route, never from the last event. */
  index(b: Block, c: Context) {
    const w = this.incoming(b, c, "索引");
    if (!w) return c.current;
    const key = this.read(w.a, c, w.out);
    this.unit(key);
    this.record(w.id, c, key);
    return key;
  }
  /** Permit an external effect only when both layers allow this traversal. */
  permits(w: Wire, c: Context) {
    if (this.layer(c.source).off.includes(w.id)) return false;
    return c.current === c.source || !this.layer(c.current).receiveOff?.includes(w.id);
  }
  /** Select a single enabled supplier. */
  incoming(b: Block, c: Context, p: string) {
    const matches = this.g.wires.filter(
      (w) =>
        w.b === b.id &&
        w.port === p &&
        this.permits(w, c),
    );
    if (matches.length > 1) throw Error("跨层输入冲突");
    return matches[0];
  }
  /** Record the actual route including passive reads. */
  record(wire: string, c: Context, actor = c.current) {
    this.passages.push({
      wire,
      actor,
      event: c.id,
      source: c.source,
      depth: this.depth,
      frame: this.frame,
    });
    if (this.passages.length > 1500) this.passages.splice(0, 500);
  }
  /** Resolve an instance by numeric identity. */
  unit(id: number) {
    const u = this.g.units.find((u) => u.id === id);
    if (!u) throw Error("未知实例");
    return u;
  }
  /** Look up a graph definition. */
  block(id: string) {
    return this.g.blocks.find((b) => b.id === id)!;
  }
  /** Resolve the active layer at this endpoint. */
  layer(id: number) {
    return this.g.layers.find((l) => l.name === this.unit(id).layer)!;
  }
  /** Expose only inputs with an enabled outgoing route in the actor's template. */
  inputs(actor: number) {
    const { off } = this.layer(actor);
    const active = new Set(
      this.g.wires
        .filter((w) => w.out === "执行" && !off.includes(w.id))
        .map((w) => w.a),
    );
    return this.g.blocks.filter((b) => b.k === "input" && active.has(b.id));
  }
  /** Read parameter overrides without mutating the graph. */
  param(b: Block, id: number) {
    return this.layer(id).values[b.id] ?? b.n;
  }
  /** Read the most recent ancestor snapshot. */
  snapshot(id: string, c?: Context): number | undefined {
    const table=this.snapshots.get(id);
    while (c && table) {
      const v = table.get(c.eventKey);
      if (v !== undefined) return v;
      c = c.parent;
    }
  }
  /** Pull scalar dependencies only at the consuming operation. */
  read(id: string, c: Context, out = "值", path: string[] = []): number {
    if (path.includes(id)) throw Error("纯数值环路 " + id);
    const b = this.block(id),
      n = this.param(b, c.current);
    const input = (port: string) =>
      port === "右" && b.fixed !== undefined ? b.fixed : this.inputValue(b, c, port, 0, [...path, id]);
    switch (b.k) {
      case "relay": return input(b.channel==="index"?"索引":"值");
      case "constant":
        return n;
      case "tap": {
        const key = this.snapshot(id,c);
        if (key === undefined) throw Error(b.label + " 当前事件及父事件均未绑定索引");
        return key;
      }
      case "reference":
      case "state":
        return this.dictionary(id).get(this.index(b, c))!;
      case "register": {
        const v = this.snapshot(id, c);
        if (v === undefined) throw Error(b.label + " 尚未采样");
        return v;
      }
      case "space":
        return c.counts[id] ?? 0;
      case "timer": {
        const t = this.remaining(id, this.index(b, c));
        return out === "激活" ? Number(t > 0) : t;
      }
      case "signal":
        return (
          (
            {
              源索引: c.source,
              索引: c.current,
              来源: c.source,
              目标: c.target,
              当前: c.current,
              编号: c.id,
              数量: c.count,
            } as Record<string, number>
          )[out] ?? c.payload
        );
      case "mul":
        return input("左") * input("右");
      case "add":
        return input("左") + input("右");
      case "sub":
        return input("左") - input("右");
      case "le": {
        const left=input("左"), right=input("右");
        switch(b.comparison){
          case "eq": return Number(left===right);
          case "lt": return Number(left<right);
          case "gt": return Number(left>right);
          case "ge": return Number(left>=right);
          default: return Number(left<=right);
        }
      }
      case "div": {
        const r = input("右");
        if (!r) throw Error("除数为零");
        return input("左") / r;
      }
      default:
        throw Error("无法读取 " + id);
    }
  }
  /** Resolve scalar wiring on the initiating layer, reading local state on the active unit. */
  inputValue(
    b: Block,
    c: Context,
    p: string,
    fallback: number,
    path: string[] = [],
  ) {
    const w = this.incoming(b, c, p);
    if (!w) return fallback;
    const value = this.read(w.a, c, w.out, path);
    this.record(w.id, c);
    return value;
  }
  /** Return remaining frames from the timer's own dictionary. */
  remaining(id: string, actor: number) {
    return Math.max(0, (this.timers.get(id)?.get(actor)?.at ?? 0) - this.frame);
  }
  /** Allocate a weak key for one event and its unchanged context copies. */
  private identity() {
    const eventKey = { id: ++this.serial };
    return { id: eventKey.id, eventKey };
  }
  /** Create an independent request and propagate synchronously. */
  fire(id: string, u: number) {
    this.budget = 0;
    const c: Context = {
      ...this.identity(),
      current: u,
      target: u,
      source: u,
      count: 1,
      payload: 0,
      counts: {},
    };
    this.emit(id, "执行", c);
    return c;
  }
  /** Forward in explicit wire order; passive links never trigger work. */
  emit(id: string, out: string, c: Context, origin=id) {
    if (++this.budget > 500) throw Error("同帧触发过多，请检查反馈或添加延迟");
    this.log.unshift({
      frame: this.frame,
      c,
      node: id,
      text: this.block(id).label + " · " + out,
    });
    this.log.length = Math.min(this.log.length, 150);
    for (const w of this.g.wires)
      if (
        w.a === id &&
        w.out === out &&
        this.permits(w, c)
      ) {
        if (mode(out) === "effect") {
          if(this.block(w.b).k==="relay"){
            this.record(w.id,c);
            this.emit(w.b,"修改",c,origin);
            continue;
          }
          const actor = this.index(this.block(w.b), c);
          this.record(w.id, c, actor);
          const table = this.dictionary(w.b);
          const value = table.get(actor)!,
            m = this.param(this.block(origin), c.source);
          table.set(
            actor,
            m === 0
              ? c.payload
              : m === 2
                ? value * c.payload
                : value + Math.sign(m) * c.payload,
          );
        } else {
          this.record(w.id, c);
          this.depth++;
          try {
            this.run(this.block(w.b), w.port, c);
          } finally {
            this.depth--;
          }
        }
      }
  }
  /** Execute one triggered operation; references keep delayed ancestors alive. */
  run(b: Block, p: string, c: Context) {
    const id = b.id,
      actor = b.k === "timer" ? this.index(b, c) : c.current,
      n = this.param(b, c.source);
    const send = (out: string, x = c) => this.emit(id, out, x);
    const val = (port = "值", fallback = 0) =>
      this.inputValue(b, c, port, fallback);
    const delay = (duration: number, run: () => void) =>
      this.jobs.push({
        at: this.frame + Math.max(1, Math.round(duration)),
        node: id,
        actor,
        c,
        run,
      });
    switch (b.k) {
      case "relay":
        send(b.channel==="pulse"?"携值":"继续");
        break;
      case "tap": {
        // Bind only the continuation. Siblings still see their own nearest ancestor.
        const child={...c,parent:c,...this.identity()};
        this.snapshots.get(id)!.set(child.eventKey,c.current);
        send("继续",child);
        break;
      }
      case "sample":
        send("携值", {
          ...c,
          parent: c,
          ...this.identity(),
          payload: val("值", c.payload),
        });
        break;
      case "register": {
        this.snapshots.get(id)!.set(c.eventKey, val("值", c.payload));
        send("完成");
        break;
      }
      case "timeline": {
        if (p === "停止") {
          this.jobs = this.jobs.filter(
            (j) => j.node !== id || j.actor !== actor,
          );
          break;
        }
        const beats = [n, ...(b.beats ?? [])]
          .map((t, index) => ({ t, index }))
          .sort((a, b) => a.t - b.t);
        beats.forEach(({ t, index }, i) => {
          if (t > 0)
            delay(t, () => {
              send("到时");
              send(index ? "分拍" + index : "主拍");
              if (i === beats.length - 1) send("结束");
            });
        });
        send("开始");
        beats.forEach(({ t, index }, i) => {
          if (t <= 0) {
            send("到时");
            send(index ? "分拍" + index : "主拍");
            if (i === beats.length - 1) send("结束");
          }
        });
        break;
      }
      case "timer": {
        const left = this.remaining(id, actor);
        const table = this.timers.get(id)!;
        const duration = p === "解除" ? 0 : val("时长", n);
        const prev = table.get(actor);
        if (prev) this.jobs = this.jobs.filter((j) => j !== prev);
        table.delete(actor);
        const bound = { ...c, current: actor };
        if (p === "解除") {
          if (left) send("解除完成", bound);
          break;
        }
        const job: Job = {
          node: id,
          actor,
          c: bound,
          at:
            this.frame +
            Math.max(1, Math.round(duration + (p === "延长" ? left : 0))),
          run: () => {
            table.delete(actor);
            send("到期", bound);
          },
        };
        table.set(actor, job);
        this.jobs.push(job);
        if (!left) send("开始", bound);
        break;
      }
      case "space": {
        const hits = this.query(
          this.g.units,
          this.unit(c.current),
          val("范围", n),
        );
        c.count = hits.length;
        c.counts = { ...c.counts, [id]: hits.length };
        const legacy = this.g.wires.some((w) => w.a === id && w.out === "逐个");
        for (const target of hits) {
          this.unit(target);
          send("命中", {
            ...c,
            parent: c,
            ...this.identity(),
            target,
            current: target,
          });
          if (legacy)
            send("逐个", { ...c, parent: c, ...this.identity(), target });
        }
        send("完成");
        break;
      }
      case "target":
      case "source":
        send("完成", {
          ...c,
          ...this.identity(),
          parent: c,
          current: b.k === "target" ? c.target : c.source,
        });
        break;
      case "effect": {
        const v = b.fixed ?? val("值", c.payload);
        send("修改", { ...c, payload: v });
        send("完成");
        send("携值", { ...c, ...this.identity(), parent: c, payload: v });
        break;
      }
      case "range": {
        const index=rangeIndex(b.limits??defaultLimits,val("值"));
        if(index>=0)send(rangePort(index));
        break;
      }
      case "gate":
        send(val("条件") ? "是" : "否");
        break;
      case "split": {
        const fork = { ...c, parent: c, ...this.identity() };
        for (const side of ["A", "B"])
          send(side, { ...fork, parent: fork, fork, ...this.identity() });
        break;
      }
      case "join": {
        if (!c.fork) throw Error("等待需要并行来源");
        const m = this.joins.get(c.fork) ?? new Map<string, string[]>();
        this.joins.set(c.fork, m);
        const seen = m.get(id) ?? [];
        if (!seen.includes(p)) seen.push(p);
        m.set(id, seen);
        if (seen.length === 2) {
          seen.push("done");
          send("完成", c.fork);
        }
        break;
      }
    }
  }
  /** Advance time explicitly, preserving insertion order for equal due dates. */
  step(frames = 1) {
    for (let i = 0; i < frames; i++) {
      this.frame++;
      this.budget = 0;
      let j: Job | undefined;
      while ((j = this.jobs.find((j) => j.at <= this.frame))) {
        this.jobs.splice(this.jobs.indexOf(j), 1);
        j.run();
      }
    }
  }
}
