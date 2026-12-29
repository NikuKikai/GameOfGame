import {
  memo,
  useEffect,
  useMemo,
  useState,
  createContext,
  useContext,
  useRef,
} from "react";
import { Handle, Preview } from "./view/Socket";
import {
  FiLayers,
  FiGrid,
  FiBox,
  FiPlus,
  FiCopy,
  FiTrash2,
  FiPlay,
  FiPause,
  FiRotateCcw,
  FiActivity,
  FiSliders,
  FiChevronRight,
  FiDownload,
  FiUpload,
  FiCpu,
} from "react-icons/fi";
import { ConstantNode } from "./view/ConstantNode";
import { OperatorNode } from "./view/OperatorNode";
import { StateNode } from "./view/StateNode";
import { route, separate } from "./view/route";
import { TimelineTriggerNode } from "./view/TimelineTriggerNode";
import { BoxNode } from "./view/BoxNode";
import type { FormalNodeData, OperatorType } from "./view/types";
import "./view/formal.css";
const Resize = createContext<FormalNodeData["resize"]>(() => {});
import {
  ReactFlow,
  BaseEdge,
  type EdgeProps,
  Background,
  Position,
  useReactFlow,
  useUpdateNodeInternals,
  type Node,
  type NodeProps,
  type ReactFlowProps,
  type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  demo,
  validate,
  ports,
  colors,
  mode,
  titles,
  type Block,
  type Graph,
  type Kind,
} from "./model";
import { Engine, type Passage } from "./runtime";

type Dot = Passage & { start: number };
/** Animate only traversed edges. The simulation clock never waits for SVG playback. */
function RoutedEdge(props: EdgeProps) {
  const { path, x, y, arrow, stem } = route(
    props,
    props.data?.lanes as Parameters<typeof route>[1],
  );
  const dots = (props.data?.dots ?? []) as Dot[];
  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        labelX={x}
        labelY={y}
        label={props.label}
        labelStyle={props.labelStyle}
        labelBgStyle={props.labelBgStyle}

        style={props.style}
      />
      <path
        d={stem}
        stroke={props.style?.stroke}
        strokeWidth={props.style?.strokeWidth}
        opacity={props.style?.opacity}
        pointerEvents="none"
      />
      <path
        d={arrow}
        fill={props.style?.stroke}
        opacity={props.style?.opacity}
        pointerEvents="none"
      />
      {dots.map((d) => (
        <MovingIndex key={d.start + ":" + d.event} dot={d} path={path} />
      ))}
    </>
  );
}
/** Anchor each token to wall time even if zoom or layout remounts its edge. */
function MovingIndex({ dot, path }: { dot: Dot; path: string }) {
  const [delay] = useState(() => dot.start - performance.now());
  return (
    <g
      className="movingIndex"
      style={{
        offsetPath: "path('" + path + "')",
        animationDelay: delay + "ms",
      }}
    >
      <title>
        信号 {dot.event} · #{dot.source} → #{dot.actor}
      </title>
      <circle
        r="14"
        fill={"hsl(" + ((dot.actor * 83 + 110) % 360) + " 72% 74%)"}
      />
      <text textAnchor="middle" dy="5">
        {dot.actor}
      </text>
    </g>
  );
}
const edgeTypes = { routed: RoutedEdge };

type View = Node<{
  b: Block;
  value: string;
  progress: number;
  folded: boolean;
  active: boolean;
  dim: boolean;
  inputs: string[];
  outputs: string[];
}>;
/** Render a scalar socket, event pin or timer ring without owning simulation state. */
function Card({ data, selected, id }: NodeProps<View>) {
  const { value, inputs, outputs } = data;
  const update = useUpdateNodeInternals();
  const signature = JSON.stringify([inputs, outputs, value.length > 0]);
  useEffect(() => update(id), [id, signature, update]);
  return <NodeShape data={data} selected={selected} id={id} />;
}
/** Share the exact canvas shapes with the library. */
function NodeShape({
  data,
  selected,
  id,
}: Pick<NodeProps<View>, "data" | "selected" | "id">) {
  const { b, value, progress, inputs, outputs, active, dim, folded } = data;
  const resize = useContext(Resize);
  const operatorType: OperatorType | undefined = (
    {
      mul: "multiply",
      sub: "subtract",
      div: "div",
      add: "add",
      le: "lessOrEqual",
    } as Partial<Record<Kind, OperatorType>>
  )[b.k];
  const Shape = operatorType
    ? OperatorNode
    : (
        {
          constant: ConstantNode,
          state: StateNode,
          reference: StateNode,

          input: BoxNode,
          effect: BoxNode,
          timeline: TimelineTriggerNode,
          gate: BoxNode,
        } as Partial<Record<Kind, typeof BoxNode>>
      )[b.k];
  if (!folded && ["sample", "tap", "register"].includes(b.k)) {
    return (
      <div
        className={[
          "formal",
          "joint",
          b.k,
          selected ? "selected" : "",
          active ? "active" : "",
          dim ? "dim" : "",
        ].join(" ")}
        title={b.label}
      >
        {[inputs, outputs].map((names, i) =>
          names.map((name, j) => (
            <Handle
              key={i + name}
              type={i ? "source" : "target"}
              position={i ? Position.Right : Position.Left}
              id={name}
              title={name}
              style={{
                top: names.length === 1 ? "50%" : j === 0 ? "25%" : "75%",
                backgroundColor: i
                  ? colors[mode(name)]
                  : name === "值"
                    ? colors.value
                    : colors.trigger,
              }}
            />
          )),
        )}
      </div>
    );
  }
  if (!folded && Shape) {
    const frames = value.replace(/f$/, "").split(" · ");
    const data: FormalNodeData = {
      nodeId: id,
      resize,
      label: b.label,
      operatorType,
      kind:
        b.k === "reference"
          ? "state"
          : ["timeline", "input", "gate"].includes(b.k)
            ? "trigger"
            : b.k,
      triggerType:
        b.k === "input"
          ? "interactive"
          : b.k === "timeline"
            ? "timeline"
            : "truth",
      inputs: inputs.map((id) => ({
        id,
        kind:
          id === "索引"
            ? "index"
            : id === "修改"
              ? "effect"
              : ["条件", "值", "左", "右"].includes(id)
                ? "value"
                : "trigger",
      })),
      outputs: outputs.map((id) => ({ id, kind: mode(id) })),
      params: [{ id: "mode", value }],
      current: value,
      displayValue: value,
      timelinePorts: [
        "开始",
        "主拍",
        ...(b.beats ?? []).map((_, i) => "分拍" + (i + 1)),
        "到时",
        "结束",
      ].map((port, i) => ({
        id: port,
        port,
        tick:
          i === 0
            ? "0"
            : port === "到时"
              ? "∀"
              : port === "结束"
                ? "■"
                : frames[i - 1],
      })),
    };
    return (
      <div
        className={[
          "formal",
          selected ? "selected" : "",
          active ? "active" : "",
          dim ? "dim" : "",
        ].join(" ")}
      >
        <Shape data={data} />
      </div>
    );
  }
  if (!folded) {
    const symbol = (
      {
        space: "◎",
        target: "→",
        source: "↩",
        split: "⑂",
        join: "⋈",
        signal: "ID",
      } as Partial<Record<Kind, string>>
    )[b.k];
    return (
      <div
        className={[
          "formal",
          selected ? "selected" : "",
          active ? "active" : "",
          dim ? "dim" : "",
        ].join(" ")}
      >
        <div className={"compactNode special " + b.k} title={b.label}>
          {b.k === "timer" ? (
            <div
              className="ring"
              style={{
                background:
                  "conic-gradient(#55e0be " + 360 * progress + "deg,#344354 0)",
              }}
            >
              <span>{value}</span>
            </div>
          ) : (
            symbol
          )}
          <div className="externalLabel">
            {b.label}
            {b.k === "space" ? " · " + value : ""}
          </div>
          {[inputs, outputs].map((list, i) =>
            list.map((name, j) => (
              <Handle
                key={i + name}
                id={name}
                title={name}
                position={i ? Position.Right : Position.Left}
                type={i ? "source" : "target"}
                style={{
                  top: ((j + 1) * 100) / (list.length + 1) + "%",
                  background:
                    colors[
                      i
                        ? mode(name)
                        : name === "索引"
                          ? "index"
                          : ["值", "时长", "范围"].includes(name)
                            ? "value"
                            : "trigger"
                    ],
                }}
              />
            )),
          )}
        </div>
      </div>
    );
  }
  return (
    <div
      className={
        "card " +
        (folded ? "region" : b.k) +
        " " +
        (selected ? "selected " : "") +
        (active ? "active " : "") +
        (dim ? "dim" : "")
      }
    >
      <small>{folded ? "区域" : titles[b.k]}</small>
      <strong>{b.label}</strong>
      {b.k === "timer" && !folded ? (
        <div
          className="ring"
          style={{
            background:
              "conic-gradient(#55e0be " + progress * 360 + "deg,#344354 0)",
          }}
        >
          <span>{value}</span>
        </div>
      ) : (
        value && <b>{value}</b>
      )}
      <div className="pins">
        {[inputs, outputs].map((list, i) => (
          <div key={i}>
            {list.map((name) => (
              <div key={name} className="pin">
                <Handle
                  id={name}
                  type={i ? "source" : "target"}
                  position={i ? Position.Right : Position.Left}
                  style={{
                    background:
                      colors[
                        i
                          ? mode(name)
                          : name === "修改"
                            ? "effect"
                            : [
                                  "值",
                                  "左",
                                  "右",
                                  "条件",
                                  "范围",
                                  "时长",
                                ].includes(name)
                              ? "value"
                              : "trigger"
                      ],
                  }}
                />
                {name}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
const groups: [string, Kind[]][] = [
  ["输入与时序", ["input", "timeline", "timer", "gate"]],
  ["状态与索引", ["state", "reference", "register", "tap", "signal"]],
  ["数值运算", ["constant", "add", "sub", "mul", "div", "le"]],
  ["空间与作用", ["space", "sample", "effect"]],
  ["流程控制", ["split", "join", "source", "target"]],
];
const fields: Partial<Record<Kind, string>> = {
  state: "初始值",
  constant: "数值",
  space: "范围",
  timeline: "主触发帧",
  timer: "持续帧数",
  effect: "运算方式",
};
/** Draw static examples with the same glyphs and port positions as real nodes. */
const Thumbnail = memo(function Thumbnail({ kind }: { kind: Kind }) {
  const [inputs, outputs] = ports(kind);
  const value =
    (
      {
        timeline: "6f",
        timer: "60f",
        state: "100",
        reference: "100",
        constant: "1",
        register: "R",
        effect: "−",
      } as Partial<Record<Kind, string>>
    )[kind] ?? "";
  return (
    <span className="thumbnail" aria-hidden="true">
      <NodeShape
        id={kind}
        selected={false}
        data={{
          b: { k: kind, id: kind, label: titles[kind], x: 0, y: 0, n: 1 },
          inputs,
          outputs,
          value,
          active: false,
          dim: false,
          folded: false,
          progress: 0.68,
        }}
      />
    </span>
  );
});
/** Edit the numeric parameter using meaningful names for effect operations. */
function Parameter({
  kind,
  value,
  placeholder,
  change,
}: {
  kind: Kind;
  value: number | "";
  placeholder?: number;
  change: (v: string) => void;
}) {
  return kind === "effect" ? (
    <select value={value} onChange={(ev) => change(ev.target.value)}>
      {placeholder !== undefined && <option value="">使用默认</option>}
      {["扣除", "赋值", "增加", "乘以"].map((name, i) => (
        <option key={name} value={i - 1}>
          {name}
        </option>
      ))}
    </select>
  ) : (
    <input
      type="number"
      value={value}
      placeholder={String(placeholder ?? "")}
      onChange={(ev) => change(ev.target.value)}
    />
  );
}
const nodeTypes = {
  card: memo(
    Card,
    (a, b) =>
      a.selected === b.selected &&
      a.data.b.label === b.data.b.label &&
      a.data.b.k === b.data.b.k &&
      a.data.value === b.data.value &&
      a.data.progress === b.data.progress &&
      a.data.active === b.data.active &&
      a.data.dim === b.data.dim &&
      a.data.folded === b.data.folded &&
      a.data.inputs.join("/") === b.data.inputs.join("/") &&
      a.data.outputs.join("/") === b.data.outputs.join("/"),
  ),
};
const grid: [number, number] = [16, 16];
/** Keep transient drag coordinates local, including during simulation refreshes. */
function Canvas({ nodes = [], onNodesChange, ...props }: ReactFlowProps<View>) {
  const [preview, setPreview] = useState<Map<string, XYPosition>>(
    () => new Map(),
  );
  const [sizes, setSizes] = useState<
    Map<string, { width: number; height: number }>
  >(() => new Map());
  const measuredNodes = useMemo(
    () => nodes.map((n) => ({ ...n, measured: sizes.get(n.id) })),
    [nodes, sizes],
  );
  const visible = measuredNodes.map((n) => {
    const position = preview.get(n.id);
    return position ? { ...n, position, dragging: true } : n;
  });
  return (
    <ReactFlow<View>
      {...props}
      nodes={visible}
      edges={separate(props.edges ?? [], visible)}
      snapGrid={grid}
      zoomOnDoubleClick={false}
      onNodesChange={(changes) => {
        const dimensions = changes.filter((c) => c.type === "dimensions");
        if (dimensions.length)
          setSizes((prev) => {
            const next = new Map(prev);
            for (const d of dimensions)
              if (d.dimensions) next.set(d.id, d.dimensions);
            return next;
          });
        const moves = changes.filter((c) => c.type === "position");
        if (moves.length)
          setPreview((prev) => {
            const next = new Map(prev);
            for (const m of moves) {
              if (m.dragging && m.position) next.set(m.id, m.position);
              else next.delete(m.id);
            }
            return next;
          });
        const commit = changes.filter(
          (c) =>
            c.type === "select" ||
            (c.type === "position" && !c.dragging && c.position),
        );
        if (commit.length) onNodesChange?.(commit);
      }}
    />
  );
}
const key = "gameofgame.v3";
/** Load the last valid design, with a safe example fallback. */
function load() {
  try {
    const g = JSON.parse(localStorage.getItem(key) ?? "null");
    validate(g);
    return g as Graph;
  } catch {
    return demo();
  }
}
/** Save only the static model. */
function download(g: Graph) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(g, null, 2)], { type: "application/json" }),
  );
  a.download = "game-v3.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/** Edit one shared model and inspect its independent execution contexts. */
export default function App() {
  const [e, set] = useState(() => new Engine(load())),
    g = e.g;
  const [unit, U] = useState(g.units[0].id),
    [layer, L] = useState(""),
    [sel, S] = useState(""),
    [multi, M] = useState<string[]>([]);
  const [playing, P] = useState(false),
    [, refresh] = useState(0),
    [msg, note] = useState("");
  const [zoom, Z] = useState(1),
    [fold, F] = useState<string[]>([]);
  const flow = useReactFlow();
  const panel = useRef<HTMLElement>(null);
  /** Fit explicit layout bounds even before React Flow measures custom nodes. */
  function fitLayout(blocks: Block[]) {
    if (!blocks.length) return;
    const x = Math.min(...blocks.map((b) => b.x)),
      y = Math.min(...blocks.map((b) => b.y));
    const host = panel.current;
    if (!host) return;
    const width =
      Math.max(
        ...blocks.map(
          (b) => b.x + Math.max(110, 96 + 16 * (b.beats?.length ?? 0)),
        ),
      ) - x;
    const height = Math.max(...blocks.map((b) => b.y + 110)) - y;
    const zoom = Math.max(
      0.15,
      Math.min(
        1.5,
        (host.clientWidth - 60) / width,
        (host.clientHeight - 80) / height,
      ),
    );
    void flow.setViewport({
      x: (host.clientWidth - width * zoom) / 2 - x * zoom,
      y: (host.clientHeight - height * zoom) / 2 - y * zoom,
      zoom,
    });
    Z(zoom);
  }
  const layoutBlocks = useRef(g.blocks);
  layoutBlocks.current = g.blocks;
  /** Refit only on host resize, never on simulation updates or node drags. */
  useEffect(() => {
    const host = panel.current;
    if (!host) return;
    const observer = new ResizeObserver(() => fitLayout(layoutBlocks.current));
    observer.observe(host);
    return () => observer.disconnect();
  }, [flow]);
  const currentEdit = useRef(edit);
  currentEdit.current = edit;
  const resizeTimeline = useMemo(
    () => (id: string, count: number) =>
      currentEdit.current((d) => {
        const node = d.blocks.find((a) => a.id === id)!;
        const beats = (node.beats ?? []).slice(0, count - 4);
        while (beats.length < count - 4)
          beats.push((beats.at(-1) ?? node.n) + 6);
        node.beats = beats;
      }),
    [],
  );
  const [snap, setSnap] = useState(true);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const u = e.unit(unit),
    l = g.layers.find((l) => l.name === layer),
    b = g.blocks.find((b) => b.id === sel),
    w = g.wires.find((w) => w.id === sel);
  const animation = useRef<{ engine: Engine; dots: Dot[] }>({
    engine: e,
    dots: [],
  });
  if (animation.current.engine !== e)
    animation.current = { engine: e, dots: [] };
  const inputsForUnit = e.inputs(unit);
  /** Use the same template filter for on-canvas actions and the input panel. */
  function fire(id: string) {
    if (inputsForUnit.some((a) => a.id === id)) run(() => e.fire(id, unit));
  }
  /** Run one command with bounded failures and update the projection. */
  function run(fn: () => void) {
    try {
      fn();
      note("");
    } catch (err) {
      P(false);
      note(String(err));
    }
    const now = performance.now();
    const dots = animation.current.dots.filter((d) => d.start + 410 > now);
    const lanes = new Map<string, number>();
    for (const d of dots) lanes.set(d.wire, d.start + 145);
    for (const p of e.passages.splice(0)) {
      const start = Math.max(
        now + Math.min(p.depth, 10) * 270,
        lanes.get(p.wire) ?? 0,
      );
      if (start > now + 4500) continue;
      dots.push({ ...p, start });
      lanes.set(p.wire, start + 145);
    }
    animation.current.dots = dots;
    refresh((x) => x + 1);
  }
  /** Persist model changes and reset only for semantic edits. */
  function edit(fn: (d: Graph) => void, layout = false) {
    run(() => {
      const d = structuredClone(g);
      fn(d);
      validate(d);
      if (!layout) {
        P(false);
        set(new Engine(d));
      } else {
        e.g = d;
      }
      if (!d.units.some((x) => x.id === unit)) U(d.units[0].id);
      if (!d.layers.some((x) => x.name === layer)) L("");
      localStorage.setItem(key, JSON.stringify(d));
    });
  }
  /** Replace the document after validation. */
  function replace(d: Graph) {
    validate(d);
    edit((x) => Object.assign(x, d));
    S("");
    M([]);
    F([]);
    L("");
    U(d.units[0].id);

    requestAnimationFrame(() => fitLayout(d.blocks));
  }
  /** Stop the interval whenever playback or the model changes. */
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => run(() => e.step()), 1000 / 30);
    return () => clearInterval(t);
  }, [playing, e]);
  /** Update a selected node without losing its connections. */
  function patch(p: Partial<Block>) {
    edit((d) =>
      Object.assign(
        d.blocks.find((x) => x.id === sel)!,
        p,
      ),
    );
  }
  /** Return the visible representative of a collapsed region. */
  function rep(x: Block) {
    return x.group && (fold.includes(x.group) || zoom < 0.38)
      ? "group:" + x.group
      : x.id;
  }
  const byId = (id: string) => rep(e.block(id));
  const hidden = (id: string) => !!l?.off.includes(id);
  const edges = g.wires
    .filter((x) => byId(x.a) !== byId(x.b) || byId(x.a) === x.a)
    .map((x) => {
      const color = colors[mode(x.out)];
      return {
        id: x.id,
        type: "routed",
        data: { dots: animation.current.dots.filter((d) => d.wire === x.id) },

        source: byId(x.a),
        target: byId(x.b),
        sourceHandle: byId(x.a) === x.a ? x.out : x.id,
        targetHandle: byId(x.b) === x.b ? x.port : x.id,
        style: {
          stroke: color,
          opacity: hidden(x.id) ? 0.16 : 1,
          strokeWidth: x.id === sel ? 4 : x.out === "修改" ? 3 : 1.7,
          strokeDasharray: mode(x.out) === "trigger" ? "6 4" : undefined,
        },
        label:
          x.id === sel && x.out !== "修改" ? x.out + " → " + x.port : undefined,
        labelStyle: { fill: "#fff" },
        labelBgStyle: { fill: "#293d50" },
      };
    });
  const nodes: View[] = [];
  for (const x of g.blocks) {
    const id = rep(x),
      folded = id !== x.id;
    if (nodes.some((n) => n.id === id)) continue;
    const [inputs, outputs] = folded
      ? [
          edges.filter((a) => a.target === id).map((a) => a.id),
          edges.filter((a) => a.source === id).map((a) => a.id),
        ]
      : ports(x.k, x.beats);
    const n = l ? (l.values[x.id] ?? x.n) : e.param(x, unit),
      left = e.remaining(x.id, unit);

    const value = folded
      ? ""
      : x.k === "timer"
        ? left + "f"
        : x.k === "state" || x.k === "reference"
          ? String(e.dictionary(x.id).get(unit))
          : x.k === "constant"
            ? String(n)
            : x.k === "timeline"
              ? [n, ...(x.beats ?? [])].join(" · ") + "f"
              : x.k === "space"
                ? "r " + n
                : x.k === "effect"
                  ? n === 0
                    ? "="
                    : n === 2
                      ? "×"
                      : n < 0
                        ? "−"
                        : "+"
                  : "";
    const related = g.wires.filter((a) => byId(a.a) === id || byId(a.b) === id);
    nodes.push({
      id,
      type: "card",
      position: { x: x.x, y: x.y },
      selected: sel === id || multi.includes(id),
      data: {
        b: folded ? { ...x, label: x.group! } : x,
        value,
        progress: Math.min(1, left / Math.max(1, n)),
        inputs,
        outputs,
        folded,
        active: e.log.some((t) => t.node === x.id && t.frame === e.frame),
        dim: related.length > 0 && related.every((a) => hidden(a.id)),
      },
    });
  }
  /** Create a fresh or cloned layer and keep new routes local. */
  function newLayer() {
    const name = prompt("新模板名称")?.trim();
    if (!name || g.layers.some((a) => a.name === name)) return;
    edit((d) =>
      d.layers.push(
        l
          ? { ...structuredClone(l), name }
          : { name, values: {}, off: g.wires.map((a) => a.id) },
      ),
    );
    L(name);
  }
  /** Delete a selected graph element and remove stale references. */
  function remove() {
    edit((d) => {
      d.blocks = d.blocks.filter((a) => a.id !== sel);
      d.wires = d.wires.filter((a) => ![a.id, a.a, a.b].includes(sel));
      for (const layer of d.layers) {
        delete layer.values[sel];
        layer.off = layer.off.filter((i) => d.wires.some((a) => a.id === i));
      }
    });
    S("");
  }
  /** Toggle a route in the selected role. */
  function toggle(id: string) {
    if (!l) return;
    edit((d) => {
      const a = d.layers.find((a) => a.name === layer)!;
      a.off = a.off.includes(id)
        ? a.off.filter((i) => i !== id)
        : [...a.off, id];
    });
  }
  /** Insert a detached operator at the viewport center. */
  function add(k: Kind) {
    const id = crypto.randomUUID(),
      p = flow.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 });
    const ref =
      k === "reference"
        ? b?.k === "state"
          ? b
          : g.blocks.find((x) => x.k === "state")
        : undefined;
    if (k === "reference" && !ref) return note("请先创建状态");
    edit((d) =>
      d.blocks.push({
        id,
        k,
        label: ref ? "↗ " + ref.label : titles[k],
        ref: ref?.id,
        ...p,
        n: 1,
      }),
    );
    S(id);
  }
  return (
    <main>
      <header>
        <strong>
          <FiLayers /> Game of Game
        </strong>
        <button onClick={() => download(g)}>
          <FiDownload />
          导出
        </button>
        <label className="file">
          <FiUpload />
          导入
          <input
            hidden
            type="file"
            accept=".json"
            onChange={async (ev) => {
              const file = ev.target.files?.[0];
              ev.target.value = "";
              if (file) {
                const text = await file.text();
                run(() => replace(JSON.parse(text)));
              }
            }}
          />
        </label>
        <button onClick={() => confirm("替换当前图？") && replace(demo())}>
          示例
        </button>
        <div className="snapGroup">
          <button
            aria-pressed={snap}
            onClick={() => setSnap(!snap)}
            title="网格吸附"
          >
            <FiGrid />
            吸附
          </button>
        </div>
        <span className="grow" />
        {msg && (
          <div className="error" role="alert" onClick={() => note("")}>
            {msg}
          </div>
        )}
        <b>{e.frame} f</b>

        <button
          title="重置模拟"
          aria-label="重置模拟"
          onClick={() => edit(() => {})}
        >
          <FiRotateCcw />
        </button>
        {[1, 6, 60].map((i) => (
          <button key={i} onClick={() => run(() => e.step(i))}>
            +{i}
          </button>
        ))}
        <button
          aria-label={playing ? "暂停" : "播放"}
          aria-pressed={playing}
          onClick={() => P(!playing)}
        >
          {playing ? <FiPause /> : <FiPlay />} 30 fps
        </button>
      </header>
      <aside className="library">
        <div className="panel">
          <h3>
            <FiLayers />
            模板库
            <button
              className="tool"
              onClick={newLayer}
              title={l ? "复制模板" : "新建模板"}
              aria-label={l ? "复制模板" : "新建模板"}
            >
              {l ? <FiCopy /> : <FiPlus />}
            </button>
          </h3>
          <div className="list">
            {["", ...g.layers.map((a) => a.name)].map((a) => (
              <button
                className="row"
                key={a}
                aria-pressed={layer === a}
                onClick={() => {
                  L(a);
                  const m = g.units.find((x) => x.layer === a);
                  if (m) U(m.id);
                }}
              >
                {a ? <FiBox /> : <FiGrid />}
                {a || "全局结构"}
              </button>
            ))}
          </div>
        </div>
        <div className="panel">
          <h3>
            <FiGrid />
            节点库
          </h3>
          <div className="catalog">
            <Preview.Provider value={true}>
              {groups.map(([name, kinds], i) => (
                <details key={name} open={i < 4}>
                  <summary>
                    <FiChevronRight />
                    {name}
                  </summary>
                  <div className="palette">
                    {kinds.map((k) => (
                      <button
                        key={k}
                        onClick={() => add(k)}
                        title={"添加" + titles[k]}
                      >
                        <Thumbnail kind={k} />
                        {titles[k]}
                      </button>
                    ))}
                  </div>
                </details>
              ))}
            </Preview.Provider>
            <details>
              <summary>
                <FiChevronRight />
                连线图例
              </summary>
              {Object.entries(colors).map(([k, c], i) => (
                <div className="legend" key={k}>
                  <i
                    style={{
                      borderColor: c,
                      borderStyle: k === "trigger" ? "dashed" : "solid",
                    }}
                  />
                  {["角色索引", "数值", "信号", "作用量", "携值信号"][i]}
                </div>
              ))}
            </details>
          </div>
        </div>
      </aside>
      <section ref={panel}>
        <Resize.Provider value={resizeTimeline}>
          <Canvas
            proOptions={{ hideAttribution: true }}
            snapToGrid={snap}
            onNodeContextMenu={(ev, x) => {
              if (x.data.b.k !== "effect" || x.data.folded) return;
              ev.preventDefault();
              S(x.id);
              setMenu({ x: ev.clientX, y: ev.clientY });
            }}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onInit={() => requestAnimationFrame(() => fitLayout(g.blocks))}
            minZoom={0.15}
            deleteKeyCode={null}
            onMoveEnd={(_, v) => Z(v.zoom)}
            onNodeClick={(ev, x) => {
              setMenu(null);
              if (ev.shiftKey || ev.ctrlKey || ev.metaKey) return;
              S(x.id);
              M([]);
            }}
            onSelectionEnd={() =>
              setTimeout(
                () =>
                  M(
                    flow
                      .getNodes()
                      .filter((n) => n.selected)
                      .map((n) => n.id),
                  ),
                0,
              )
            }
            onNodesChange={(changes) => {
              const moves = changes.filter(
                (a) => a.type === "position" && a.position,
              );
              if (moves.length)
                edit((d) => {
                  for (const m of moves)
                    if (m.type === "position" && m.position) {
                      const list = d.blocks.filter((a) => rep(a) === m.id),
                        first = list[0];
                      if (first) {
                        const dx = m.position.x - first.x,
                          dy = m.position.y - first.y;
                        list.forEach((a) => {
                          a.x += dx;
                          a.y += dy;
                        });
                      }
                    }
                }, true);
              const selections = changes.filter((a) => a.type === "select");
              if (selections.length)
                M((prev) => {
                  const s = new Set(prev);
                  for (const a of selections)
                    if (a.type === "select") {
                      if (a.selected) s.add(a.id);
                      else s.delete(a.id);
                    }
                  return [...s];
                });
            }}
            onNodeDoubleClick={(_, x) => {
              if (x.data.folded) {
                F(fold.filter((a) => a !== x.data.b.group));
                flow.zoomTo(0.7);
              } else if (x.data.b.k === "input") fire(x.id);
            }}
            onPaneClick={() => {
              setMenu(null);
              S("");
              M([]);
            }}
            onEdgeClick={(_, a) => {
              setMenu(null);
              S(a.id);
            }}
            onEdgeDoubleClick={(_, a) => toggle(a.id)}
            onConnect={(a) =>
              edit((d) => {
                if (
                  a.source.startsWith("group:") ||
                  a.target.startsWith("group:")
                )
                  throw Error("双击展开区域后再接线");
                const id = crypto.randomUUID();
                d.wires.push({
                  id,
                  a: a.source,
                  b: a.target,
                  out: a.sourceHandle!,
                  port: a.targetHandle!,
                });
                if (l)
                  for (const x of d.layers)
                    if (x.name !== layer) x.off.push(id);
              })
            }
          >
            <Background gap={16} color="#364353" />
          </Canvas>
        </Resize.Provider>
        {menu && b?.k === "effect" && (
          <div
            style={{ position: "fixed", left: menu.x, top: menu.y, zIndex: 10 }}
          >
            {["−", "=", "+", "×"].map((name, i) => (
              <button
                key={name}
                onClick={() => {
                  patch({ n: i - 1 });
                  setMenu(null);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </section>
      <aside className="inspector">
        <div className="panel">
          <h3>
            <FiBox />
            实例
            <button
              className="tool"
              aria-label="添加实例"
              title={"添加实例 · " + (layer || u.layer)}
              onClick={() => {
                const id = Math.max(...g.units.map((a) => a.id)) + 1;
                const template = layer || u.layer;
                edit((d) =>
                  d.units.push({ id, layer: template, team: 1, position: 0 }),
                );
                U(id);
                L(template);
              }}
            >
              <FiPlus />
            </button>
          </h3>
          <div className="list">
            {g.units.map((a) => (
              <button
                key={a.id}
                className="row"
                aria-pressed={unit === a.id}
                onClick={() => {
                  U(a.id);
                  L(a.layer);
                }}
              >
                <small>#{a.id}</small>
                <strong>{a.layer}</strong>
                <span className="stats">
                  {g.blocks
                    .filter((n) => n.k === "state")
                    .map((n) => (
                      <span key={n.id}>
                        {n.label} <b>{e.dictionary(n.id).get(a.id)}</b>
                      </span>
                    ))}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="panel">
          <h3>
            <FiSliders />
            实例属性
            <small>
              #{unit} · {u.layer}
            </small>
          </h3>
          {(["team", "position"] as const).map((k) => (
            <label key={k}>
              {k === "team" ? "队伍" : "位置"}{" "}
              <input
                type="number"
                value={u[k]}
                onChange={(ev) =>
                  edit((d) => {
                    d.units.find((a) => a.id === unit)![k] = Number(
                      ev.target.value,
                    );
                  })
                }
              />
            </label>
          ))}
        </div>
        {inputsForUnit.length > 0 && (
          <div className="panel">
            <h3>
              <FiActivity />
              输入
            </h3>
            <div className="actions">
              {inputsForUnit.map((a) => (
                <button
                  key={a.id}
                  className="action"
                  onClick={() => fire(a.id)}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {(b || w || multi.length > 1) && (
          <div className="panel properties">
            <h3>
              <FiCpu />
              {b ? "节点属性" : w ? "连线属性" : "选区"}
              {b && <small>{titles[b.k]}</small>}
            </h3>
            {multi.length > 1 && (
              <button
                onClick={() => {
                  const name = prompt("区域名");
                  if (name) {
                    edit(
                      (d) =>
                        d.blocks
                          .filter((a) => multi.includes(a.id))
                          .forEach((a) => (a.group = name)),
                      true,
                    );
                    F([...fold, name]);
                    M([]);
                  }
                }}
              >
                折叠所选 {multi.length} 节点
              </button>
            )}
            {b && (
              <>
                <label>
                  名称
                  <input
                    value={b.label}
                    onChange={(ev) => patch({ label: ev.target.value })}
                  />
                </label>
                {b.k === "reference" && (
                  <label>
                    共享状态
                    <select
                      value={b.ref}
                      onChange={(ev) =>
                        patch({
                          ref: ev.target.value,
                          label: "↗ " + e.block(ev.target.value).label,
                        })
                      }
                    >
                      {g.blocks
                        .filter((x) => x.k === "state")
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.label}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {fields[b.k] && (
                  <>
                    <label>
                      {fields[b.k]}
                      <Parameter
                        kind={b.k}
                        value={b.n}
                        change={(v) => patch({ n: Number(v) })}
                      />
                    </label>
                    {l && (
                      <label>
                        {layer} 覆盖
                        <Parameter
                          kind={b.k}
                          value={l.values[b.id] ?? ""}
                          placeholder={b.n}
                          change={(v) =>
                            edit((d) => {
                              const values = d.layers.find(
                                (a) => a.name === layer,
                              )!.values;
                              if (v === "") delete values[b.id];
                              else values[b.id] = Number(v);
                            })
                          }
                        />
                      </label>
                    )}
                  </>
                )}
                {b.k === "timeline" && (
                  <label>
                    额外触发帧
                    <input
                      key={b.id}
                      placeholder="如 3, 9"
                      defaultValue={b.beats?.join(",")}
                      onBlur={(ev) =>
                        patch({
                          beats: ev.target.value
                            .split(",")
                            .filter(Boolean)
                            .map(Number)
                            .filter(Number.isFinite),
                        })
                      }
                    />
                  </label>
                )}

                {b.group && (
                  <button onClick={() => F([...fold, b.group!])}>
                    折叠 {b.group}
                  </button>
                )}
                <button className="danger" onClick={remove}>
                  <FiTrash2 />
                  删除节点
                </button>
              </>
            )}
            {w && (
              <>
                <p>
                  {e.block(w.a).label} / {w.out} → {e.block(w.b).label} /{" "}
                  {w.port}
                </p>
                <button
                  aria-pressed={w.local}
                  onClick={() =>
                    edit((d) => {
                      d.wires.find((a) => a.id === sel)!.local = !w.local;
                    })
                  }
                >
                  跟随当前对象
                </button>
                {l && (
                  <button
                    aria-pressed={!hidden(w.id)}
                    onClick={() => toggle(w.id)}
                  >
                    模板启用
                  </button>
                )}
                {["trigger", "pulse"].includes(mode(w.out)) && (
                  <button
                    onClick={() => {
                      const id = crypto.randomUUID();
                      edit((d) => {
                        const a = e.block(w.a),
                          z = e.block(w.b);
                        d.blocks.push({
                          id,
                          k: "tap",
                          label: "索引",
                          n: 0,
                          x: (a.x + z.x) / 2,
                          y: (a.y + z.y) / 2,
                        });
                        d.wires.push({
                          id: crypto.randomUUID(),
                          a: id,
                          out: "继续",
                          b: w.b,
                          port: w.port,
                        });
                        Object.assign(
                          d.wires.find((x) => x.id === w.id)!,
                          { b: id, port: "执行" },
                        );
                      });
                      S(id);
                    }}
                  >
                    插入 ID 分接点
                  </button>
                )}
                <button className="danger" onClick={remove}>
                  <FiTrash2 />
                  删除连线
                </button>
              </>
            )}
          </div>
        )}
      </aside>
    </main>
  );
}
