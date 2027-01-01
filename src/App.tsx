import {t,help,errorText,languages,setLocale,useLocale} from "./i18n";
import {flushSync} from "react-dom";
import {Gallery,prefix} from "./view/Gallery";
import { acceptsLink,cornerRole,reconnectJunction, migrateCorners, corners, junction, resolveLink } from "./view/junction";
import { Legend, Roster, navigateMenu } from "./view/WorkspacePanels";
import { body, regions, placement, place, type Region } from "./view/frames";
import { HoverTip } from "./view/HoverTip";
import { compactRoutes, physicalExample, removeUnusedSignals } from "./physicalExample";
import { preparePermissions, idViews, emphasis, pinKey, type IdView } from "./activeRoutes";
import { scaleY, sideSocket, specialOutline } from "./view/geometry";
import { centeredHandle, PortGlyph } from "./view/nodeViewUtils";
import {
  memo,
  useEffect,
  useMemo,
  useState,
  createContext,
  useContext,
  useRef,
} from "react";
import { Handle, Preview, PortFocus } from "./view/Socket";
import {
  FiGlobe, FiInfo, FiEdit3,
  FiEye,
  FiEyeOff,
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
  ReactFlow, ConnectionMode,
  BaseEdge,
  ViewportPortal,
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
  demo,upgradeCastSnapshot,
  comparisons,defaultLimits,rangeLabel,rangePort,validLimits,
  validate,
  blockPorts,
  literalPort,
  ports,
  colors,
  mode,
  titles,
  type Block,
  type Graph,
  type FrameSpace,
  type Kind,
} from "./model";
import { mergeConsumption, endfield, upgradeDamage, upgradeRelays, upgradeRoster, simplifyEndfield, arts, targetId } from "./endfield";
import { Engine, type Passage } from "./runtime";

type Dot = Passage & { start: number };
/** Animate only traversed edges. The simulation clock never waits for SVG playback. */
function RoutedEdge(props: EdgeProps) {
  const { path, arrow, tip, stem } = route(
    props,
    props.data?.lanes as Parameters<typeof route>[1],
  );
  const dots = (props.data?.dots ?? []) as Dot[];
  return (
    <>
      <g className={props.selected ? "selectedWire" : undefined} data-tip={props.data?.hint as string}>
      <BaseEdge
        id={props.id}
        path={path}
        style={props.style}
      />
      <path
        d={stem}
        stroke={props.style?.stroke}
        style={{ strokeWidth: props.style?.strokeWidth }}
        opacity={props.style?.opacity}
        pointerEvents="none"
      />
      <path
        d={arrow}
        style={{
          transformOrigin: `${tip.x}px ${tip.y}px`,
          scale: "var(--glyphScale, 1)",
        }}
        fill={props.style?.stroke}
        opacity={props.style?.opacity}
        pointerEvents="none"
      />
      </g>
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
        {t("信号")} {dot.event} · #{dot.source} → #{dot.actor}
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
  active: boolean;
  roles?: string[];
  focus?: Record<string, number>;
  inputs: string[];
  outputs: string[];
}>;
/** Render a scalar socket, event pin or timer ring without owning simulation state. */
function Card({ data, selected, id }: NodeProps<View>) {
  const { value, inputs, outputs } = data;
  const update = useUpdateNodeInternals();
  const signature = JSON.stringify([inputs, outputs, value.length > 0]);
  useEffect(() => update(id), [id, signature, update]);
  return <PortFocus.Provider value={data.focus ?? {}}><NodeShape data={data} selected={selected} id={id} /></PortFocus.Provider>;
}
/** Share the exact canvas shapes with the library. */
function NodeShape({
  data,
  selected,
  id,
}: Pick<NodeProps<View>, "data" | "selected" | "id">) {
  useLocale();
  const { b, value, progress, inputs, outputs, active } = data;
  const resize = useContext(Resize);
  const operatorType: OperatorType | undefined = (
    {
      mul: "multiply",
      sub: "subtract",
      div: "div",
      add: "add",
      le: b.comparison ?? "le",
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
  const diamond=junction(b);
  const joint = diamond || ["sample", "tap", "register"].includes(b.k);
  const shape = specialOutline(b.k,b.limits?.length);
  const outlineStyle = { width: shape.width, height: shape.height, borderRadius: shape.radius };
  /** Place a socket on the outline independently of its visible size. */
  function socket(side: number, index: number, count: number) {
    const point = sideSocket(shape, side ? "right" : "left", index, count, joint || (b.k==="range" && !!side));
    return centeredHandle(point.x, point.y);
  }
  /** Always draw the socket independently of its larger interaction target. */
  function sockets(){
    if(diamond){
      const label=b.channel?({value:"数值",index:"索引",trigger:"信号",pulse:"携值信号",effect:"作用量"})[b.channel]:"待连接";
      return corners.map((side,index)=>{
        const role=data.roles?.[index]??"free";
        const x=side==="left"?0:side==="right"?24:12;
        const y=side==="top"?0:side==="bottom"?24:12;
        return <span key={side}>
          <i className={"bidirectional "+role+((b.channel==="value" || b.channel==="index")?" scalar":"")} style={{left:x,top:y,opacity:"max(var(--port-min, 1), "+(data.focus?.["output"+side]??1)+")"}}/>
          <Handle className="hiddenHandle" id={side} title={(role==="free"?"双向":role==="input"?"输入":"输出")+label} type="source"
            position={side as Position} style={centeredHandle(x,y)}/>
        </span>;
      });
    }
    return <>
      <svg className="socketLayer" width={shape.width} height={shape.height}>
        {[inputs,outputs].map((list,i)=>list.map((name,j)=>{
          const point=sideSocket(shape,i?"right":"left",j,list.length,joint || (b.k==="range" && !!i));
          const kind=i?mode(name):name==="索引"?"index":
            ["值","时长","范围"].includes(name)?"value":"trigger";
          return <PortGlyph key={i+name} direction={i?"output":"input"} port={{id:name,kind}} {...point}/>;
        }))}
      </svg>
      {[inputs,outputs].map((list,i)=>list.map((name,j)=>
        <Handle className="hiddenHandle" key={i+name} id={name}
          title={b.k==="range" && i?rangeLabel(b.limits??defaultLimits,j):name}
          type={i?"source":"target"} position={i?Position.Right:Position.Left}
          style={socket(i,j,list.length)}/>
      ))}
    </>;
  }
  if (joint) {
    return (
      <div
        className={[
          "formal",
          "joint",
          b.k,
          selected ? "selected" : "",
          active ? "active" : "",

        ].join(" ")}

        style={outlineStyle}
      >
        {diamond && <svg width="24" height="24" className="diamond"><path d="M1 12 12 1 23 12 12 23Z"/></svg>}
        {b.k==="register" && <b className="regLetter">R</b>}
        {b.k === "sample" && (
          <svg className="jointCorners" viewBox="0 0 26 22" aria-hidden="true">
            <path d="M11 1H8A7 7 0 0 0 1 8V9 M15 1H18A7 7 0 0 1 25 8V9 M1 13V14A7 7 0 0 0 8 21H11 M25 13V14A7 7 0 0 1 18 21H15" />
          </svg>
        )}
        {sockets()}
      </div>
    );
  }
  if (Shape) {
    const frames = value.replace(/f$/, "").split(" · ");
    const data: FormalNodeData = {
      nodeId: id,
      resize,
      label: t(b.label),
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

        ].join(" ")}
      >
        <Shape data={data} />
      </div>
    );
  }
  {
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

        ].join(" ")}
      >
        <div className={"compactNode special " + b.k} style={outlineStyle}>
          {b.k==="range" ? <svg className="rangeScale" width={shape.width} height={shape.height}>
            <path d={"M32 "+scaleY(shape,0)+"V"+scaleY(shape,1)}/>
            {(b.limits??defaultLimits).map((v,i)=>{
              const y=scaleY(shape,i/outputs.length);
              const mid=scaleY(shape,(i+0.5)/outputs.length);
              return <g key={i}>
                <path d={"M27 "+y+"h10 M32 "+mid+"H48"}/>
                <text x="24" y={y} dominantBaseline="central" textAnchor="end" fontSize={Math.min(11,32/String(v).length)}>{v}</text>
              </g>;
            })}
          </svg> : b.k === "timer" ? (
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
            <span className="specialSymbol">{symbol}</span>
          )}
          <div className="externalLabel">
            {t(b.label)}
            {b.k === "space" ? " · " + value : ""}
          </div>
          {sockets()}
        </div>
      </div>
    );
  }
}
type LibraryKind=Exclude<Kind,"signal">;
const nodeHelp:Record<LibraryKind,string>={
  input:"生成信号\t新事件键、携带值 0\n初始索引\tsource、current、target 都是发起实例 ID",
  relay:"合并或分发同类型的连线。每次触发都单独转发，不等待其他输入。每个角只能用于一个方向。",
  timeline:"节拍列表\t主拍与分拍各自相对启动帧的偏移量\n执行\t按时间顺序触发，停止时取消该实例在此节点的待执行任务",
  timer:"计时字典\t实例 ID → 到期任务\n任务内容\t到期帧、信号上下文和到期操作\n操作\t启动重置计时，延长累加剩余时间，解除删除任务",
  gate:"信号到达时读取条件。非零走「是」，零走「否」。",
  range:"下限列表\t例如 [0, 1, 4]\n输出区间\t[0, 1)、[1, 4)、≥ 4\n触发\t按输入值选择一个出口，低于首段不输出",
  state:"状态字典\t实例 ID → 数值\n读写键\t绿线指定的 ID，默认用 current\n生命示例\t{A → 500, B → 320}",
  reference:"保存内容\t被引用的状态节点 ID\n读写\t按实例 ID 访问原状态的同一份字典",
  register:"节点字典\t事件键 → 数值快照\n写入\t优先取数值线，否则取信号携带值\n读取\t当前事件无记录时，沿父事件逐级查找",
  tap:"节点字典\t事件键 → 实例 ID\n写入\t派生子信号，用子事件键记录此刻的 current\n绿线读取\t先查当前事件，再沿父事件逐级查找\n同帧示例\t{事件② → B，事件③ → D}",
  constant:"默认值\t一个数值\n模板覆盖\t当前实例的模板按节点 ID 提供替代值",
  add:"将左值与右值相加。右值可设为固定数值或从连线读取。",
  sub:"用左值减去右值。右值可设为固定数值或从连线读取。",
  mul:"将左值与右值相乘。右值可设为固定数值或从连线读取。",
  div:"用左值除以右值。除数为零时会报错。",
  le:"比较左右两值。条件成立输出 1，否则输出 0。比较方式和固定阈值可在属性面板设置。",
  space:"查询结果\t命中实例 ID 列表\n逐个命中\t每个 ID 派生一条信号，current 和 target 设为该 ID\n数量\t信号内按空间节点 ID 记录命中数",
  sample:"信号字段\tpayload（携带的数值）\n触发\t派生新事件，将数值输入写入 payload。未接线时沿用原值",
  effect:"向相连的状态发出赋值、加、减或乘操作。例如减去 20 点生命。携值出口传递本次操作数。",
  split:"派生信号\tA、B 各有独立事件键，共享同一个分叉标识 fork",
  join:"等待记录\t分叉标识 → 等待节点 ID → 已到达端口列表\n触发\t同一次分叉的 A、B 都到达后，输出一次完成信号",
  source:"修改信号\tcurrent = source\n作用\t切回最初发起信号的实例，保留 target",
  target:"修改信号\tcurrent = target\n作用\t切回本条信号最近命中的实例，保留 source",
};
const groups: [string, LibraryKind[]][] = [
  ["输入与时序", ["input","relay", "timeline", "timer", "gate","range"]],
  ["状态与索引", ["state", "reference", "register", "tap"]],
  ["数值运算", ["constant", "add", "sub", "mul", "div", "le"]],
  ["空间与作用", ["space", "sample", "effect"]],
  ["流程控制", ["split", "join", "source", "target"]],
];
const fields: Partial<Record<Kind, string>> = {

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
        state: "?",
        reference: "?",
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
      {placeholder !== undefined && <option value="">{t("使用默认")}</option>}
      {["扣除", "赋值", "增加", "乘以"].map((name, i) => (
        <option key={name} value={i - 1}>
          {t(name)}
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
      a.data.roles?.join()===b.data.roles?.join() &&
      a.data.b.limits?.join()===b.data.b.limits?.join() &&
      a.data.b.channel === b.data.b.channel &&
      a.data.b.comparison === b.data.b.comparison &&
      a.data.value === b.data.value &&
      a.data.progress === b.data.progress &&
      a.data.active === b.data.active &&
      a.data.focus === b.data.focus &&
      a.data.inputs.join("/") === b.data.inputs.join("/") &&
      a.data.outputs.join("/") === b.data.outputs.join("/"),
  ),
};
const grid: [number, number] = [16, 16];
/** Keep transient drag coordinates local, including during simulation refreshes. */
function Canvas({ nodes = [], onNodesChange, frames, layout, ...props }: ReactFlowProps<View> & {
  frames?: FrameSpace[];
  layout: (change: (graph: Graph) => void) => void;
}) {
  const flow = useReactFlow();
  const [draft, setDraft] = useState<Region>();
  const [editing, setEditing] = useState("");
  /** Preview a frame gesture locally and commit once on release. */
  function start(ev: React.PointerEvent, frame: Region, corner = "") {
    if (ev.button !== 0) return;
    ev.stopPropagation();
    const handle = ev.currentTarget;
    handle.setPointerCapture(ev.pointerId);
    const origin = flow.screenToFlowPosition({x:ev.clientX, y:ev.clientY});
    const members = nodes.filter(n => n.data.b.group === frame.name);
    /** Move edges independently while keeping existing members inside. */
    function resized(dx:number,dy:number):Region {
      const r=frame.rect;
      if(!corner) return {...frame,rect:{...r,x:r.x+dx,y:r.y+dy}};
      const boxes=members.map(n=>body(n.data.b,sizes.get(n.id)));
      const x=corner.includes("w")?Math.min(r.x+dx,r.x+r.width-48,...boxes.map(b=>b.x-2)):r.x;
      const y=corner.includes("n")?Math.min(r.y+dy,r.y+r.height-48,...boxes.map(b=>b.y-2)):r.y;
      const width=corner.includes("e")?Math.max(48,r.width+dx,...boxes.map(b=>b.x+b.width+2-x)):r.x+r.width-x;
      const height=corner.includes("s")?Math.max(48,r.height+dy,...boxes.map(b=>b.y+b.height+2-y)):r.y+r.height-y;
      return {...frame,rect:{x,y,width,height}};
    }
    /** Convert screen motion to graph coordinates at the current zoom. */
    function move(event: PointerEvent) {
      if (event.pointerId !== ev.pointerId) return;
      const point = flow.screenToFlowPosition({x:event.clientX, y:event.clientY});
      const dx = point.x-origin.x, dy = point.y-origin.y;
      if (!corner) {
        setPreview(new Map(members.map(n => [n.id, {x:n.position.x+dx, y:n.position.y+dy}])));
      }
      setDraft(resized(dx,dy));
    }
    /** Retain the final pointer position, including quick drags. */
    function finish(event: PointerEvent) {
      if (event.pointerId !== ev.pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      setPreview(new Map());
      setDraft(undefined);
      if (event.type === "pointercancel") return;
      const point = flow.screenToFlowPosition({x:event.clientX, y:event.clientY});
      const dx = point.x-origin.x, dy = point.y-origin.y;
      if (!dx && !dy) return;
      const next=base.map(f=>f.name===frame.name?resized(dx,dy):f);
      const items=new Map(measuredNodes.map(n=>{
        const box=body(n.data.b,n.measured);
        if(!corner && n.data.b.group===frame.name){ box.x+=dx; box.y+=dy; }
        return [n.id,box];
      }));
      if(!placement(next,items,frame.name).invalid.size)
        layout(g=>{place(g,next,items,frame.name);});
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }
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
  const base=regions(measuredNodes,frames);
  const shown=base.map(f=>draft?.name===f.name?draft:f);
  const items=new Map(measuredNodes.filter(n=>draft || preview.has(n.id)).map(n=>
    [n.id,{...body(n.data.b,n.measured),...preview.get(n.id)}] as const));
  const status=placement(shown,items,draft?.name);
  const visible = measuredNodes.map((n) => {
    const position = preview.get(n.id);
    if(status.invalid.has(n.id)) return {...n, position:position??n.position,className:(n.className??"")+" invalidDrop"};
    return position ? { ...n, position, dragging: true } : n;
  });
  return (
    <ReactFlow<View>
      {...props}
      nodes={visible}
      edges={separate(props.edges ?? [], visible, id=>flow.getInternalNode(id)?.internals.handleBounds)}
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
        const settled=moves.filter(m=>!m.dragging && m.position);
        if(settled.length){
          const moved=new Map(settled.map(m=>[m.id,{...body(nodes.find(n=>n.id===m.id)!.data.b,sizes.get(m.id)),...m.position!}] as const));
          if(!placement(base,moved).invalid.size) layout(g=>{place(g,base,moved);});
        }
        const commit=changes.filter(c=>c.type==="select");
        if (commit.length) onNodesChange?.(commit);
      }}
    >
      {props.children}
      <ViewportPortal>{groupFrames(status, shown, name=>nodes.some(n=>n.data.b.group===name), start, editing, setEditing, layout)}</ViewportPortal>
    </ReactFlow>
  );
}
/** Track measured bounds during drags without introducing parent nodes. */
function groupFrames(status: ReturnType<typeof placement>, frames: Region[], nodesInGroup:(name:string)=>boolean,
  start: (ev: React.PointerEvent, frame: Region, corner?: string) => void,
  editing: string, setEditing: (name: string) => void,
  layout: (change: (graph: Graph) => void) => void,
) {
  return frames.map(f => {
    const {name,rect:r}=f;
    return (
      <div className={"graphFrame nodrag nopan nowheel"+(status.invalid.has(name)?" invalidDrop":status.hot.has(name)?" accepting":"")} key={name} style={{
        left:r.x, top:r.y,width:r.width,height:r.height
      }}>
        {editing === name ?
          <input className="frameName" aria-label={t("分组名称")} defaultValue={t(name)}
            autoFocus onFocus={ev => ev.currentTarget.select()}
            onKeyDown={ev => {
              ev.stopPropagation();
              if (ev.key === "Escape") ev.currentTarget.value = t(name);
              if (["Enter","Escape"].includes(ev.key)) ev.currentTarget.blur();
            }}
            onBlur={ev => {
              setEditing("");
              const next = ev.currentTarget.value.trim();
              if (!next || next === t(name)) return;
              layout(g => {
                if (g.frames?.some(f=>f.name===next) || g.blocks.some(n => n.group === next)) throw Error("已有同名分组");
                for (const n of g.blocks) if (n.group === name) n.group = next;
                for (const frame of g.frames ?? []) if (frame.name === name) frame.name = next;
              });
            }} /> :
          <span className="frameName" data-tip={t("点击重命名")} onClick={() => setEditing(name)}>{t(name)}</span>}
        {!nodesInGroup(name) && <button className="emptyFrame" aria-label={t("删除空分组")} onClick={()=>layout(g=>{g.frames=g.frames?.filter(a=>a.name!==name);})}>×</button>}
        {["n","s","e","w","nw","ne","sw","se"].map(dir =>
          <i key={dir} className={"frameGrip " + dir}
            onPointerDown={ev => start(ev, f, dir.length === 2 ? dir : "")} />
        )}
      </div>
    );
  });
}
/** Follow the training target while the selected operator changes. */
function TargetPanel({ engine: e }: { engine: Engine }) {
  const val = (id: string) => e.state.get(id)?.get(targetId) ?? 0;
  const active = e.g.blocks.filter(
    (b) => b.k === "timer" && e.remaining(b.id, targetId) > 0,
  );
  return (
    <div className="panel targetStats">
      <h3>
        {t("训练目标")}<small>{t("生命")} {+val("生命").toFixed(1)}</small>
      </h3>
      <div>
        {e.state.has("附着") && <>{t("附着")}{" "}
        <b>
          {val("层数") ? t(arts[val("附着") - 1]) + " × " + val("层数") : t("无")}
        </b></>}
        　{t("破防")} <b>{val("破防")}</b>　{t("失衡")} <b>{val("失衡值")}</b>
      </div>
      {active.map((b) => (
        <div key={b.id}>
          {t(b.label)}
          {b.id === "腐蚀" ? " −" + Math.round(val("减抗") * 100) + "%" : ""}
          <small>{(e.remaining(b.id, targetId) / 30).toFixed(1)} s</small>
        </div>
      ))}
    </div>
  );
}
const key = prefix;
/** Load the last valid design, with a safe example fallback. */
function load(slot: string, fallback: () => Graph) {
  const graph=readGraph(slot)??preparePermissions(fallback());
  migrateCorners(graph);
  return graph;
}
/** Restore and upgrade the document before fixing its endpoints. */
function readGraph(slot: string):Graph|undefined {
  try {
    const g = JSON.parse(localStorage.getItem(slot) ?? "null");
    const repaired=migrateCorners(g);
    validate(g);
    const original=localStorage.getItem(slot);
    if(slot===key+".combat" && upgradeCastSnapshot(g)){
      validate(g);
      if(original && !localStorage.getItem(slot+".beforeTap"))localStorage.setItem(slot+".beforeTap",original);
      localStorage.setItem(slot,JSON.stringify(g));
    }
    if ((slot===key+".physical" && removeUnusedSignals(g)) || repaired) {
      if(original && !localStorage.getItem(slot+".beforeCleanup")) localStorage.setItem(slot+".beforeCleanup",original);
      localStorage.setItem(slot,JSON.stringify(g));
    }
    if (slot === key + ".endfield" || slot === key + ".physical") {
      const copy = structuredClone(g);
      const updated=upgradeDamage(copy);
      const merged=mergeConsumption(copy);
      if ((slot===key+".physical" && compactRoutes(copy)) || merged || updated) {
        migrateCorners(copy);
        validate(copy);
        if (!localStorage.getItem(slot + ".beforeBundles"))
          localStorage.setItem(slot + ".beforeDamage", JSON.stringify(g));
        localStorage.setItem(slot,JSON.stringify(copy));
        if (copy.permissions === "explicit") return copy as Graph;
        return preparePermissions(upgradeLayout(copy,slot));
      }
    }
    if (g.permissions === "explicit") return g as Graph;
    if (slot.endsWith(".beforeInline")) return preparePermissions(g);
    const backup = slot + ".beforePermissions";
    if (!localStorage.getItem(backup)) localStorage.setItem(backup, JSON.stringify(g));
    const graph = preparePermissions(slot === key + ".endfield" || slot === key + ".physical" ? upgradeLayout(g, slot) : g);
    validate(graph);
    localStorage.setItem(slot,JSON.stringify(graph));
    return graph;
  } catch {
    return undefined;
  }
}
/** Back up the initial layout before saving a validated, simplified copy. */
function upgradeLayout(g: Graph, slot: string) {
  try {
    const copy = structuredClone(g);
    if (slot === key + ".endfield") simplifyEndfield(copy);
    const relays = upgradeRelays(copy);
    const updated = upgradeRoster(copy) || relays;
    if (!updated && copy.wires.length === g.wires.length) return g;
    validate(copy);
    const backup = key + ".beforeInline";
    if (copy.wires.length !== g.wires.length && !localStorage.getItem(backup))
      localStorage.setItem(backup, JSON.stringify(g));
    if (updated && !localStorage.getItem(slot + ".beforeStats"))
      localStorage.setItem(slot + ".beforeStats", JSON.stringify(g));
    localStorage.setItem(slot, JSON.stringify(copy));
    return copy;
  } catch {
    return g;
  }
}
/** Save only the static model. */
function download(g: Graph) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(g, null, 2)], { type: "application/json" }),
  );
  a.download = "relatograph-v3.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/** Edit one shared model and inspect its independent execution contexts. */
export default function App() {
  const locale=useLocale();
  const [slot, setSlot] = useState(key + ".physical");
  const [e, set] = useState(() => new Engine(load(slot, physicalExample))),
    g = e.g;
  const [simulation, simulate] = useState(false);
  const [popup, showPopup] = useState<"language"|"info"|null>(null);
  const languageButton=useRef<HTMLButtonElement>(null);
  const [globalFocus,setOverview]=useState(false);
  const overview=globalFocus || !g.units.length;
  const deletion=useRef<HTMLDialogElement>(null);
  const [unit, U] = useState(g.units[0]?.id ?? 0),
    [template, L] = useState(""),
    [editView, setView] = useState<IdView>("all"),
    [multi, M] = useState<string[]>([]);
  const sel = multi.length === 1 ? multi[0] : "";
  /** Keep inspector focus and graph selection in a single state. */
  function S(id: string) {
    M(id ? [id] : []);
  }
  const [playing, P] = useState(false),
    [, refresh] = useState(0),
    [msg, note] = useState("");
  const themed =
    g.units.some(u => u.id === targetId) &&
    g.blocks.some((b) => b.id === "破防");
  const flow = useReactFlow();
  const panel = useRef<HTMLElement>(null);
  const loading=useRef<HTMLDialogElement>(null);
  /** Paint the overlay before graph construction and keep it through viewport fitting. */
  async function switchGraph(open:()=>void){
    const dialog=loading.current;
    if(!dialog || dialog.open)return;
    const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    dialog.showModal();
    try{
      await frame();
      await frame();
      if(!dialog.isConnected)return;
      flushSync(()=>run(open));
      await frame();
      await frame();
    }finally{
      dialog.close();
    }
  }
  /** Fit explicit layout bounds even before React Flow measures custom nodes. */
  function fitLayout(blocks: Block[]) {
    if (!blocks.length) {
      adjustDetail({zoom:1});
      void flow.setViewport({x:0,y:0,zoom:1});
      return;
    }
    const x = Math.min(...blocks.map((b) => b.x)),
      y = Math.min(...blocks.map((b) => b.y));
    const host = panel.current;
    if (!host) return;
    const left=host.parentElement?.querySelector(".library")?.clientWidth ?? 0;
    const right=host.parentElement?.querySelector(".inspector")?.getBoundingClientRect().width ?? 0;
    const width =
      Math.max(
        ...blocks.map(
          (b) =>
            b.x +
            Math.max(110, 96 + 16 * (b.beats?.length ?? 0)),
        ),
      ) - x;
    const height = Math.max(...blocks.map((b) => b.y + 110)) - y;
    const zoom = Math.max(
      0.05,
      Math.min(
        1.5,
        (host.clientWidth - left - right - 60) / width,
        (host.clientHeight - 80) / height,
      ),
    );
    adjustDetail({ zoom });
    void flow.setViewport({
      x: (host.clientWidth + left - right - width * zoom) / 2 - x * zoom,
      y: (host.clientHeight - height * zoom) / 2 - y * zoom,
      zoom,
    });
  }
  /** Update label scale without re-rendering the graph during zoom. */
  function adjustDetail({zoom}: {zoom:number}) {
    const host = panel.current;
    if (!host) return;
    // Limit compensation at extreme zoom so adjacent ports stay distinguishable.
    host.style.setProperty("--glyphScale", String(Math.min(2.5, 0.8 / zoom)));
    host.style.setProperty("--labelScale", String(1 / zoom));
    host.style.setProperty("--labelOpacity", String(Math.min(1, Math.max(0.2, 1.3 - zoom * 0.65))));
    host.style.setProperty("--pixel", 1 / zoom + "px");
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
  const u = g.units.find(a=>a.id===unit),
    layer = simulation ? overview ? "" : u?.layer : template,
    view = simulation ? "all" : editView,
    l = g.layers.find((l) => l.name === layer),
    b = g.blocks.find((b) => b.id === sel),
    w = g.wires.find((w) => w.id === sel);
  const animation = useRef<{ engine: Engine; dots: Dot[] }>({
    engine: e,
    dots: [],
  });
  if (animation.current.engine !== e)
    animation.current = { engine: e, dots: [] };
  const inputsForUnit = overview ? [] : e.inputs(unit);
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
      if (!d.units.some((x) => x.id === unit)) U(d.units[0]?.id ?? 0);
      if (!d.layers.some((x) => x.name === template)) L("");
      localStorage.setItem(slot, JSON.stringify(d));
    });
  }
  /** Replace the document after validation. */
  function replace(d: Graph, nextSlot = key + ".import") {
    if(nextSlot===key+".import")upgradeCastSnapshot(d);
    migrateCorners(d);
    validate(d);
    preparePermissions(d);
    const engine = new Engine(d);
    if (nextSlot === key + ".import")
      localStorage.setItem(nextSlot, JSON.stringify(d));
    setOverview(false);
    setSlot(nextSlot);
    P(false);
    set(engine);
    setMenu(null);
    S("");
    L("");
    U(d.units[0]?.id ?? 0);

    requestAnimationFrame(() => fitLayout(d.blocks));
  }
  /** Stop the interval whenever playback or the model changes. */
  useEffect(() => {
    if (!simulation || !playing) return;
    const t = setInterval(() => run(() => e.step()), 1000 / 30);
    return () => clearInterval(t);
  }, [simulation, playing, e]);
  /** Update a selected node without losing its connections. */
  function patch(p: Partial<Block>) {
    edit((d) =>
      Object.assign(
        d.blocks.find((x) => x.id === sel)!,
        p,
      ),
    );
  }
  const fixedConnected = b && g.wires.some(w => w.b === b.id && w.port === literalPort(b.k));
  const views = useMemo(() => l ? idViews(g, l) : null, [g, l]);
  const focus = useMemo(() => {
    const result = new Map<string,Record<string,number>>();
    if (views) for (const node of g.blocks) {
      const pins: Record<string,number> = {};
      blockPorts(node).forEach((names,i) => {
        const side = i ? "output" : "input";
        for (const name of names) pins[side+name] = emphasis(views,view,"ports",pinKey(node.id,side,name));
      });
      if(junction(node)) {
        for(const side of corners) pins["output"+side]=0.1;
        for(const wire of g.wires){
          const source=wire.a===node.id;
          if(!source && wire.b!==node.id)continue;
          const side=source?wire.start:wire.end;
          pins["output"+side]=Math.max(pins["output"+side],emphasis(views,view,"wires",wire.id));
        }
      }
      result.set(node.id,pins);
    }
    return result;
  }, [g, views, view]);

  /** Describe static participation separately from the template permission. */
  function participation(group: "wires" | "bodies", id: string) {
    if (!views) return "全局结构";
    const own = views.use[group].has(id), remote = views.receive[group].has(id);
    const where = own && remote ? "使用及接收" : own ? "使用" : "接收";
    if (!own && !remote) return "未启用";
    return (emphasis(views,view,group,id) === 1 ? "启用 · " : "其他视图 · ") + where;
  }
  const wireTypes = {index:"角色索引",value:"数值",trigger:"信号",effect:"作用量",pulse:"携值信号"};
  const edges = g.wires
    .map((x) => {
      const color = colors[mode(x.out)];
      return {
        id: x.id,
        type: "routed",
        selected: x.id === sel,
        zIndex: x.id === sel ? 1 : 0,
        data: {
          hint: [
            "类型\t" + wireTypes[mode(x.out)],
            "来源\t" + (e.block(x.a).label || titles[e.block(x.a).k]) + " · " + x.out,
            "目的地\t" + (e.block(x.b).label || titles[e.block(x.b).k]) + " · " + x.port,
            "视图\t" + participation("wires",x.id),
            ...(l ? ["使用\t" + (l.off.includes(x.id) ? "关闭" : "启用"),
              "接收\t" + (l.receiveOff?.includes(x.id) ? "关闭" : "启用")] : [])
          ].join("\n"),
          dots: simulation ? animation.current.dots.filter((d) => d.wire === x.id) : [],
        },

        source: x.a,
        target: x.b,
        sourceHandle: x.start ?? x.out,
        targetHandle: x.end ?? "in:"+x.port,
        style: {
          stroke: color,
          opacity: x.id === sel ? 1 : emphasis(views,view,"wires",x.id),
          strokeWidth: `calc(${x.id === sel ? 2.4 : 1.4} * var(--pixel, 1px))`,
          strokeDasharray: ["trigger","pulse"].includes(mode(x.out)) ? "calc(6 * var(--pixel, 1px)) calc(4 * var(--pixel, 1px))" : undefined,
        },
      };
    });
  const nodes: View[] = [];
  for (const x of g.blocks) {
    const id = x.id;
    const [inputs, outputs] = blockPorts(x);
    const n = l?.values[x.id] ?? x.n,
      left = simulation && !overview ? e.remaining(x.id, unit) : 0;

    const display = x.k === "timer"
        ? simulation ? overview ? "?" : left + "f" : n + "f"
        : x.k === "state" || x.k === "reference"
          ? simulation ? overview ? "?" : String(e.dictionary(x.id).get(unit) ?? "?") : l ? String(l.values[x.ref ?? x.id] ?? e.block(x.ref ?? x.id).n) : "?"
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
    const value = display + (x.fixed === undefined ? "" : x.fixed < 0 ? "(" + x.fixed + ")" : String(x.fixed));

    nodes.push({
      id,
      type: "card",
      position: { x: x.x, y: x.y },
      selected: multi.includes(id),
      style: { "--port-min": simulation ? 0 : 1, "--body-focus": emphasis(views,view,"bodies",id) } as React.CSSProperties,
      domAttributes: {
        "data-tip": [
          "类型\t" + (x.k === "le" ? "比较" : titles[x.k]),
          "名称\t" + (x.label || "未命名"),
          "视图\t" + participation("bodies",id),
          ...(views && (x.k === "timer" || x.k === "state") &&
            outputs.some(name => focus.get(id)?.["output"+name] === 1) &&
            emphasis(views,view,"bodies",id) !== 1 ? ["端口\t仅读取"] : []),
        ].join("\n"),
      } as View["domAttributes"],
      className: x.hideLabel ? "hideNodeLabel" : undefined,
      data: {
        b: x,
        roles:junction(x)?corners.map(side=>cornerRole(g.wires,id,side)):undefined,
        value,
        progress: Math.min(1, left / Math.max(1, n)),
        inputs,
        outputs,
        active: simulation && e.log.some((t) => t.node === x.id && t.frame === e.frame),
        focus: focus.get(id),
      },
    });
  }
  /** Create a fresh or cloned layer and keep new routes local. */
  function newLayer() {
    const name = prompt(t("新模板名称"))?.trim();
    if (!name || g.layers.some((a) => a.name === name)) return;
    edit((d) =>
      d.layers.push(
        l
          ? { ...structuredClone(l), name }
          : { name, values: {}, receiveOff: g.wires.map(a => a.id), off: g.wires.map((a) => a.id) },
      ),
    );
    L(name);
  }
  const associated=g.units.filter(a=>a.layer===template).length;
  /** Keep the shared graph and discard only the selected template and its instances. */
  function deleteTemplate(){
    if(!l || !template || simulation)return;
    edit(d=>{
      d.layers=d.layers.filter(a=>a.name!==template);
      d.units=d.units.filter(a=>a.layer!==template);
    });
    deletion.current?.close();
  }
  /** Delete a selected graph element and remove stale references. */
  function remove() {
    edit((d) => {
      d.blocks = d.blocks.filter((a) => a.id !== sel);
      d.wires = d.wires.filter((a) => ![a.id, a.a, a.b].includes(sel));
      for (const layer of d.layers) {
        delete layer.values[sel];
        if (layer.receiveOff) layer.receiveOff = layer.receiveOff.filter(i => d.wires.some(a => a.id === i));
        layer.off = layer.off.filter((i) => d.wires.some((a) => a.id === i));
      }
    });
    S("");
  }
  /** Toggle a route in the selected role. */
  function toggle(id: string, side: IdView = view) {
    if (!l) return;
    edit((d) => {
      const a = d.layers.find(a => a.name === layer)!;
      const enable = (side === "receive" || a.off.includes(id)) &&
        (side === "use" || !!a.receiveOff?.includes(id));
      for (const field of ["off","receiveOff"] as const) {
        if (side !== "all" && (side === "use") !== (field === "off")) continue;
        const off = new Set(a[field]);
        if (enable) off.delete(id);
        else off.add(id);
        a[field] = [...off];
      }
    });
  }
  /** Insert a detached operator at the viewport center. */
  function add(k: Kind, at?: XYPosition) {
    const id = crypto.randomUUID(),
      p = at ?? flow.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 });
    const ref =
      k === "reference"
        ? b?.k === "state"
          ? b
          : g.blocks.find((x) => x.k === "state")
        : undefined;
    if (k === "reference" && !ref) return note("请先创建状态");
    edit((d) => {
      d.blocks.push({
        id,
        k,
        label: ref ? "↗ " + ref.label : titles[k],
        ref: ref?.id,
        ...p,
        n: 1,
      });
      const box=body(d.blocks.at(-1)!);
      if(at){box.x-=box.width/2;box.y-=box.height/2;}
      if(!place(d,regions(flow.getNodes() as View[],g.frames),new Map([[id,box]]))) throw Error("节点跨越分组边界");
      S(id);
    });
  }
  return (
    <main className={simulation?"simulation":"editing"}>
      <HoverTip />
      <header>
        <strong>
          <FiLayers /> Relatograph
        </strong>
        <button onClick={() => download(g)}>
          <FiDownload />
          {t("导出")}
        </button>
        <label className="file">
          <FiUpload />
          {t("导入")}
          <input
            hidden
            type="file"
            accept=".json"
            onChange={async (ev) => {
              const file = ev.target.files?.[0];
              ev.target.value = "";
              if (file) {
                const text = await file.text();
                void switchGraph(() => replace(JSON.parse(text)));
              }
            }}
          />
        </label>
        {!simulation && l && <div className="idViews" role="group" aria-label={t("图层权限")}>
          {(["all","use","receive"] as const).map(id =>
            <button key={id} aria-pressed={view === id} onClick={() => setView(id)}
              data-tip={t({all:"使用与接收的并集，双击同时开关", use:"作为发起者允许使用的连线",receive:"允许接收其他发起者作用的连线"}[id])}>
              {t({all:"全部",use:"使用",receive:"接收"}[id])}
            </button>)}
        </div>}
        {!simulation && <div className="snapGroup">
          <button
            aria-pressed={snap}
            onClick={() => setSnap(!snap)}
            data-tip={t("网格吸附")}
          >
            <FiGrid />
            {t("吸附")}
          </button>
        </div>}
        <span className="grow" />
        {msg && (
          <div className="error" role="alert" onClick={() => note("")}>
            {errorText(msg)}
          </div>
        )}
        <div className="modeSwitch idViews" role="group" aria-label={t("工作模式")}>
          {[false,true].map(on=><button key={String(on)} aria-pressed={simulation===on}
            onClick={()=>{
              if(on===simulation)return;
              P(false);setMenu(null);showPopup(null);
              animation.current.dots=[];

              simulate(on);
            }}>{on?<FiActivity/>:<FiEdit3/>}{t(on?"模拟运行":"编辑模板")}</button>)}
        </div>
        <div className="topTools" onBlur={ev=>{if(!ev.currentTarget.contains(ev.relatedTarget))showPopup(null);}}
          onKeyDown={ev=>{
            if(ev.key==="Escape"){
              if(popup==="language")languageButton.current?.focus();
              showPopup(null);
            }
          }}>
          <Legend/>
          <button ref={languageButton} aria-label={t("语言")} data-tip={popup==="language"?undefined:t("语言")}
            aria-haspopup="menu" aria-expanded={popup==="language"}
            onClick={()=>showPopup(popup==="language"?null:"language")}><FiGlobe/></button>
          <button aria-label={t("信息")} data-tip={t("信息")} aria-expanded={popup==="info"}
            onClick={()=>showPopup(popup==="info"?null:"info")}><FiInfo/></button>
          {popup==="language" && <div className="toolPopover popupSurface popupMenu" role="menu" aria-label={t("语言选项")}
            onKeyDown={navigateMenu}>
            {Object.entries(languages).map(([code,label])=>
              <button key={code} lang={code} role="menuitemradio" aria-checked={locale===code}
                autoFocus={locale===code} tabIndex={-1} onClick={()=>{
                  setLocale(code as keyof typeof languages);
                  showPopup(null);
                  languageButton.current?.focus();
                }}>
                {label}{locale===code && <span aria-hidden="true">✓</span>}
              </button>)}
          </div>}
          {popup==="info" && <div className="toolPopover popupSurface authorInfo" role="dialog" aria-label={t("作者信息")}>
            <img src="./profile/avatar.webp" width="60" height="60" alt="肉機械"/>
            <div><b>肉機械</b> <small>NikuKikai</small>
              <a href="mailto:nikukikai@gmail.com">nikukikai@gmail.com</a>
            </div>
            <nav><a href="https://nikukikai.art/" target="_blank" rel="noreferrer">{t("个人主页 ↗")}</a>
              <a href="https://x.com/NikuKikai" target="_blank" rel="noreferrer">X / Twitter ↗</a></nav>
          </div>}
        </div>
      </header>
      {!simulation && <aside className="library">
        <Gallery key={slot} slot={slot} open={(next,created)=>switchGraph(()=>{
          const fallback=next===key+".physical"?physicalExample:next===key+".endfield"?endfield:
            next===key+".combat"?demo:()=>{throw Error("图无法加载，已保留原存档");};
          replace(created??load(next,fallback),next);
        })}/>
        <div className="panel">
          <h3>
            <FiLayers />
            {t("模板库")}
            <button
              className="tool"
              onClick={newLayer}
              data-tip={t(l ? "复制模板" : "新建模板")}
              aria-label={t(l ? "复制模板" : "新建模板")}
            >
              {l ? <FiCopy /> : <FiPlus />}
            </button>
            <button className="tool" aria-label={t("删除模板")} disabled={!l} data-tip={l?t("删除模板"):undefined}
              onClick={()=>deletion.current?.showModal()}><FiTrash2/></button>
          </h3>
          <dialog className="galleryDialog" ref={deletion}>
            <h3>{t("删除模板")}</h3>
            <p>{t("确定删除「{0}」？",t(template))}{associated>0 && t("将同时删除 {0} 个关联实例。",associated)}{t("此操作无法撤销。")}</p>
            <footer><button autoFocus onClick={()=>deletion.current?.close()}>{t("取消")}</button>
              <button className="danger" onClick={deleteTemplate}>{t("删除")}</button></footer>
          </dialog>
          <div className="list">
            {["", ...g.layers.map((a) => a.name)].map((a) => (
              <button
                className="row"
                key={a}
                aria-pressed={layer === a}
                onClick={() => {
                  L(a);

                }}
              >
                {a ? <FiBox /> : <FiGrid />}
                {t(a || "全局结构")}
              </button>
            ))}
          </div>
        </div>
        <div className="panel">
          <h3>
            <FiGrid />
            {t("节点库")}
          </h3>
          <div className="catalog">
            <Preview.Provider value={true}>
              {groups.map(([name, kinds], i) => (
                <details key={name} open={i < 4}>
                  <summary>
                    <FiChevronRight />
                    {t(name)}
                  </summary>
                  <div className="palette">
                    {kinds.map((k) => (
                      <button
                        key={k}
                        draggable onDragStart={ev=>{ev.dataTransfer.setData("application/x-game-node",k);ev.dataTransfer.effectAllowed="copy";}}
                        onClick={() => add(k)}
                        data-tip={help(k,nodeHelp[k])} aria-description={help(k,nodeHelp[k])}
                      >
                        <Thumbnail kind={k} />
                        {t(titles[k])}
                      </button>
                    ))}
                  </div>
                </details>
              ))}
            </Preview.Provider>
          </div>
        </div>
      </aside>}
      <section ref={panel} onDragOver={ev=>{ev.preventDefault();ev.dataTransfer.dropEffect="copy";}}
        onDrop={ev=>{
          ev.preventDefault();
          if(simulation) return;
          const k=ev.dataTransfer.getData("application/x-game-node") as Kind;
          if(Object.hasOwn(titles,k)) add(k,flow.screenToFlowPosition({x:ev.clientX,y:ev.clientY}));
        }}>
        <dialog ref={loading} className="graphLoading" aria-label={t("正在加载画布")}
          onCancel={ev=>ev.preventDefault()}>
          <span role="status">{t("正在加载画布…")}</span>
        </dialog>
        <Resize.Provider value={resizeTimeline}>
          <Canvas
            frames={g.frames}
            layout={change => {if(!simulation) edit(change, true);}}
            proOptions={{ hideAttribution: true }}
            snapToGrid={snap}
            onNodeContextMenu={(ev, x) => {
              if (simulation || x.data.b.k !== "effect") return;
              ev.preventDefault();
              S(x.id);
              setMenu({ x: ev.clientX, y: ev.clientY });
            }}
            edgesReconnectable={false} nodesDraggable={!simulation} nodesConnectable={!simulation}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onInit={() =>
              requestAnimationFrame(() => fitLayout(layoutBlocks.current))
            }
            minZoom={themed ? 0.05 : 0.15}
            deleteKeyCode={null}
            onViewportChange={adjustDetail}
            onNodeDragStart={(ev, node) => {
              if (!ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !multi.includes(node.id))
                S(node.id);
            }}
            multiSelectionKeyCode={["Shift", "Control", "Meta"]}
            selectionKeyCode="Shift"
            onNodeClick={(ev, x) => {
              setMenu(null);
              if (!ev.shiftKey && !ev.ctrlKey && !ev.metaKey) S(x.id);
            }}
            onNodesChange={(changes) => {
              const selections = changes.filter((a) => a.type === "select");
              if (selections.length)
                M((prev) => {
                  const s = new Set(prev.filter(id => g.blocks.some(n => n.id === id)));
                  for (const a of selections)
                    if (a.type === "select") {
                      if (a.selected) s.add(a.id);
                      else s.delete(a.id);
                    }
                  return [...s];
                });
            }}
            onNodeDoubleClick={(_, x) => {
              if (simulation && x.data.b.k === "input") fire(x.id);
            }}
            onPaneClick={() => {
              setMenu(null);
              S("");
            }}
            onEdgeClick={(_, a) => {
              setMenu(null);
              S(a.id);
            }}
            onEdgeDoubleClick={(_, a) => {if(!simulation) toggle(a.id);}}
            connectionMode={ConnectionMode.Loose}
            isValidConnection={a=>acceptsLink(g.wires,resolveLink({...a,sourceHandle:a.sourceHandle??null,targetHandle:a.targetHandle??null},id=>e.block(id)))}
            onConnect={(a) =>
              edit((d) => {
                const link=resolveLink(a,id=>e.block(id));
                if(!link)throw Error("需要连接输出端口和输入端口");
                if(!acceptsLink(d.wires,link))throw Error("分接端口不能同时输入和输出");
                if(reconnectJunction(d,link))return;
                const id = crypto.randomUUID();
                d.wires.push({id,...link});
                if (l)
                  for (const x of d.layers) {
                      if (x.name !== layer || view === "receive") x.off.push(id);
                      if (x.name !== layer || view === "use") (x.receiveOff ??= []).push(id);
                    }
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
                {t(name)}
              </button>
            ))}
          </div>
        )}
      </section>
      <aside className="inspector">
        {simulation && <>
        <div className="panel">
          <h3><FiActivity/>{t("模拟运行")}<small>{e.frame} f</small></h3>
          <div className="simControls">


        <button
          data-tip={t("重置模拟")}
          aria-label={t("重置模拟")}
          onClick={() => edit(() => {})}
        >
          <FiRotateCcw />
        </button>
        {(themed ? [1, 30, 300] : [1, 6, 60]).map((i) => (
          <button key={i} onClick={() => run(() => e.step(i))}>
            +{i}
          </button>
        ))}
        <button
          aria-label={t(playing ? "暂停" : "播放")}
          aria-pressed={playing}
          onClick={() => P(!playing)}
        >
          {playing ? <FiPause /> : <FiPlay />} 30 fps
        </button>
          </div>
        </div>
        <Roster e={e} focus={overview?null:unit}
          select={id=>{setOverview(id===null);if(id!==null) U(id);}}
          spawn={name=>run(()=>{
            const id=Math.max(0,...g.units.map(a=>a.id))+1;
            const same=g.units.find(a=>a.layer===name);
            e.addUnit({id,layer:name,team:same?.team??1,position:same?.position??0});
            localStorage.setItem(slot,JSON.stringify(g));
            setOverview(false);
            U(id);
          })}/>
        {themed && <TargetPanel engine={e} />}
        {!overview && u && <>
        <div className="panel">
          <h3>
            <FiSliders />
            {t("实例属性")}
            <small>
              #{unit} · {t(u.layer)}
            </small>
          </h3>
          {(["team", "position"] as const).map((k) => (
            <label key={k}>
              {t(k === "team" ? "队伍" : "位置")}{" "}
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
              {t("输入")}
            </h3>
            <div className="actions">
              {inputsForUnit.map((a) => (
                <button
                  key={a.id}
                  className="action"
                  onClick={() => fire(a.id)}
                >
                  {t(a.label)}
                </button>
              ))}
            </div>
          </div>
        )}
        </>}
        {b && <div className="panel">
          <h3><FiCpu/>{t("节点属性")}<small>{t(titles[b.k])}</small></h3>
          <p>{t(b.label)}</p>
          {(b.k==="state" || b.k==="reference") && <div className="dictionary">
            <div><span>{t("实例 ID")}</span><span>{t("模板")}</span><span>{t("当前值")}</span></div>
            {[...e.dictionary(b.id)].map(([id,v])=>
              <div key={id} className={!overview && id===unit?"current":""}>
                <span>#{id}</span><span>{t(e.unit(id).layer)}</span><span>{+v.toFixed(3)}</span>
              </div>)}
          </div>}
          {!overview && b.k==="timer" && <p>{t("剩余")} {e.remaining(b.id,unit)} {t("帧")}</p>}
          {!overview && b.k==="constant" && <p>{t("数值")} {e.param(b,unit)}</p>}
        </div>}
        {w && <div className="panel"><h3>{t("连线属性")}</h3>{t(e.block(w.a).label)} · {t(w.out)} → {t(e.block(w.b).label)} · {t(w.port)}</div>}
        </>}
        {!simulation && (
          <div className="panel properties">
            <h3>
              <FiCpu />
              {t(w ? "连线属性" : multi.length>1?"选区":"节点属性")}
              {b && <small>{b.k==="le"?comparisons[b.comparison??"le"]:t(titles[b.k])}</small>}
            </h3>
            {!multi.length && <p className="emptyProperties">{t("请选择节点查看属性")}</p>}
            {multi.length > 1 && (
              <button
                onClick={() => {
                  const name = prompt(t("区域名"));
                  if (name) {
                    edit(d=>{
                      const all=flow.getNodes() as View[];
                      const existing=regions(all,d.frames);
                      if(existing.some(f=>f.name===name)) throw Error("已有同名分组");
                      const selected=all.filter(n=>multi.includes(n.id));
                      const [frame]=regions(selected.map(n=>({...n,data:{b:{...n.data.b,group:name}}})));
                      const items=new Map(all.map(n=>[n.id,body(n.data.b,n.measured)]));
                      if(!place(d,[...existing,frame],items,name)) throw Error("分组重叠或边界穿过节点");
                    },true);
                    M([]);
                  }
                }}
              >
                {t("分组所选 {0} 节点",multi.length)}
              </button>
            )}
            {b && (
              <>
                <div className="nameField">
                  <label htmlFor="nodeName">{t("名称")}</label>
                  <input id="nodeName" value={t(b.label)}
                    onChange={(ev) => patch({ label: ev.target.value })} />
                  <button className="tool" aria-label={t("显示节点标题")}
                    aria-pressed={!b.hideLabel}
                    data-tip={t(b.hideLabel ? "显示标题" : "隐藏标题")}
                    onClick={() => edit(d => {
                      d.blocks.find(n => n.id === b.id)!.hideLabel = !b.hideLabel;
                    }, true)}>
                    {b.hideLabel ? <FiEyeOff /> : <FiEye />}
                  </button>
                </div>
                {b.k === "reference" && (
                  <label>
                    {t("共享状态")}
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
                            {t(x.label)}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {b.k === "le" && (
                  <label>
                    {t("比较方式")}
                    <select value={b.comparison ?? "le"} onChange={ev => {
                      const comparison=ev.target.value as keyof typeof comparisons;
                      patch({comparison,label:Object.values<string>(comparisons).includes(b.label)?comparisons[comparison]:b.label});
                    }}>
                      <option value="le">{t("≤ 小于等于")}</option>
                      <option value="ge">{t("≥ 大于等于")}</option>
                      <option value="eq">{t("= 等于")}</option>
                      <option value="lt">{t("< 小于")}</option>
                      <option value="gt">{t("> 大于")}</option>
                    </select>
                  </label>
                )}
                {b.k==="range" && <RangeSettings key={b.id} limits={b.limits??defaultLimits}
                  apply={limits=>edit(d=>{
                    const node=d.blocks.find(n=>n.id===b.id)!;
                    const previous=node.limits??defaultLimits;
                    if(previous.slice(limits.length).some((_,i)=>d.wires.some(link=>link.a===b.id && link.out===rangePort(i+limits.length))))
                      throw Error("请先断开待删除区间的输出连线");
                    node.limits=limits;
                    if(limits.length!==previous.length && !place(d,regions(flow.getNodes() as View[],g.frames),new Map([[b.id,body(node)]])))
                      throw Error("节点超出分组，请先扩大分组");
                  })}/>}
                {literalPort(b.k) && (
                  <label>
                    {t(b.k === "le" ? "固定阈值" : b.k === "effect" ? "固定作用量" : "固定右值")}
                    <input key={b.id} type="number" step="any"
                      disabled={fixedConnected}
                      placeholder={t(fixedConnected ? "已接线" : "留空使用端口")}
                      defaultValue={b.fixed ?? ""}
                      onChange={ev => {
                        const input = ev.currentTarget;
                        if (!input.validity.badInput)
                          patch({fixed: input.value === "" ? undefined : input.valueAsNumber});
                      }} />
                  </label>
                )}
                {b.k==="state" && <>
                  <label>{l ? t(l.name)+" · "+t("创建值") : t("未指定时的创建值")}
                    <Parameter kind="state" value={l ? l.values[b.id] ?? "" : b.n} placeholder={b.n}
                      change={v=>edit(d=>{
                        if(!l){d.blocks.find(n=>n.id===b.id)!.n=Number(v);return;}
                        const values=d.layers.find(a=>a.name===layer)!.values;
                        if(v==="") delete values[b.id]; else values[b.id]=Number(v);
                      })}/>
                  </label>
                </>}

                {fields[b.k] && (
                  <>
                    <label>
                      {t(fields[b.k]!)}
                      <Parameter
                        kind={b.k}
                        value={b.n}
                        change={(v) => patch({ n: Number(v) })}
                      />
                    </label>
                    {l && (
                      <label>
                        {t(layer??"")} {t("覆盖")}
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
                    {t("额外触发帧")}
                    <input
                      key={b.id}
                      placeholder={t("如 3, 9")}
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


                <button className="danger" onClick={remove}>
                  <FiTrash2 />
                  {t("删除节点")}
                </button>
              </>
            )}
            {w && (
              <>
                <p>
                  {t(e.block(w.a).label)} / {t(w.out)} → {t(e.block(w.b).label)} /{" "}
                  {t(w.port)}
                </p>
                {l && <>
                  <button aria-pressed={!l.off.includes(w.id)}
                    onClick={() => toggle(w.id,"use")}>{t("使用")}</button>
                  <button aria-pressed={!l.receiveOff?.includes(w.id)}
                    onClick={() => toggle(w.id,"receive")}>{t("接收")}</button>
                </>}
                {(["pulse","trigger"].includes(mode(w.out)) ? ["relay","tap"] as const : ["relay"] as const).map(kind => (
                  <button key={kind}
                    onClick={() => {
                      const id = crypto.randomUUID();
                      edit((d) => {
                        const a = e.block(w.a),
                          z = e.block(w.b);
                        d.blocks.push({
                          id,
                          k: kind,
                          label: titles[kind],
                          n: 0,
                          x: (a.x + z.x) / 2,
                          y: (a.y + z.y) / 2,
                        });
                        const box=body(d.blocks.at(-1)!);
                        if(!place(d,regions(flow.getNodes() as View[],g.frames),new Map([[id,box]])))
                          throw Error("分接位置跨越分组边界");
                        const nextId = crypto.randomUUID();
                        for (const layer of d.layers) {
                          if (layer.off.includes(w.id)) layer.off.push(nextId);
                          if (layer.receiveOff?.includes(w.id)) layer.receiveOff.push(nextId);
                        }
                        d.wires.push({
                          id: nextId,
                          a: id,
                          out: ports(kind)[1][0],
                          b: w.b,
                          start:kind==="relay"?"right":undefined,
                          end:w.end,
                          port: w.port,
                        });
                        Object.assign(
                          d.wires.find((x) => x.id === w.id)!,
                          { b: id, end:kind==="relay"?"left":undefined, port: ports(kind)[0][0] },
                        );
                      });
                      S(id);
                    }}
                  >
                    {t(kind==="relay"?"插入分接点":"插入索引绑定点")}
                  </button>
                ))}
                <button className="danger" onClick={remove}>
                  <FiTrash2 />
                  {t("删除连线")}
                </button>
              </>
            )}
          </div>
        )}
      </aside>
    </main>
  );
}

/** Edit bounds together so intermediate values need not be ordered during typing. */
function RangeSettings({limits,apply}:{limits:number[];apply:(values:number[])=>void}){
  const [rows,setRows]=useState(()=>limits.map(String));
  useEffect(()=>setRows(limits.map(String)),[limits.join()]);
  const values=rows.map(Number);
  const ok=rows.every(v=>v.trim()) && validLimits(values);
  return <div className="rangeSettings">
    <h3>{t("区间下限")}<button className="tool" aria-label={t("添加区间")} onClick={()=>setRows([...rows,String(values.at(-1)!+1)])}><FiPlus/></button>
      <button className="tool" aria-label={t("删除末段")} disabled={rows.length===1} onClick={()=>setRows(rows.slice(0,-1))}><FiTrash2/></button></h3>
    {rows.map((v,i)=><label key={i}>{t("第 {0} 段",i+1)}<input type="number" step="any" value={v}
      onChange={ev=>setRows(rows.map((x,j)=>j===i?ev.target.value:x))}/>
      <small>{ok?rangeLabel(values,i):"—"}</small></label>)}
    <small>{t(ok?"含下限，不含上限。低于首段不触发。":"请按递增顺序填写下限")}</small>
    <button disabled={!ok || limits.join()===values.join()} onClick={()=>apply(values)}>{t("应用分段")}</button>
  </div>;
}
