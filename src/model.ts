export const titles = {
  input: "输入",
  tap: "索引分接",
  sample: "采样",
  reference: "状态引用",
  timeline: "时间轴",
  space: "空间查询",
  register: "寄存器",
  timer: "时限状态",
  state: "状态",
  constant: "常量",
  add: "加法",
  sub: "减法",
  mul: "乘法",
  div: "除法",
  le: "≤",
  gate: "条件",
  effect: "作用量",
  split: "并行",
  join: "等待",
  source: "返回来源",
  target: "切换目标",
  signal: "信号值",
};
export type Kind = keyof typeof titles;
export type Block = {
  id: string;
  k: Kind;
  label: string;
  x: number;
  y: number;
  n: number;
  group?: string;
  beats?: number[];
  ref?: string;
};
export type Wire = {
  id: string;
  a: string;
  b: string;
  out: string;
  port: string;
  local?: boolean;
};
export type Layer = {
  name: string;
  off: string[];
  values: Record<string, number>;
};
export type Unit = {
  id: number;
  layer: string;
  position: number;
  team: number;
};
export type Graph = {
  version: 3;
  blocks: Block[];
  wires: Wire[];
  layers: Layer[];
  units: Unit[];
};
export const colors = {
  index: "#56e4ad",
  value: "#5fc4ea",
  trigger: "#e8e2c8",
  effect: "#f0a35c",
  pulse: "#c29aff",
};
/** Derive wire semantics from the emitting socket. */
export function mode(out: string) {
  return out === "索引" || out === "源索引"
    ? "index"
    : out === "修改"
      ? "effect"
      : out === "携值"
        ? "pulse"
        : [
              "值",
              "数量",
              "来源",
              "目标",
              "当前",
              "剩余",
              "激活",
              "编号",
            ].includes(out)
          ? "value"
          : "trigger";
}
/** Describe editable ports in visual order. */
export function ports(k: Kind, beats: number[] = []): [string[], string[]] {
  switch (k) {
    case "input":
      return [[], ["执行"]];
    case "tap":
      return [["执行"], ["继续", "索引"]];
    case "sample":
      return [["执行", "值"], ["携值"]];
    case "reference":
    case "state":
      return [["索引", "修改"], ["值"]];
    case "constant":
      return [[], ["值"]];
    case "signal":
      return [
        [],
        ["源索引", "索引", "来源", "目标", "当前", "编号", "值", "数量"],
      ];
    case "register":
      return [
        ["写入", "值"],
        ["完成", "值"],
      ];
    case "timeline":
      return [
        ["启动", "停止"],
        [
          "开始",
          "到时",
          ...beats.map((_, i) => "分拍" + (i + 1)),
          "主拍",
          "结束",
        ],
      ];
    case "space":
      return [
        ["执行", "范围"],
        ["命中", "完成", "数量", "逐个"],
      ];
    case "timer":
      return [
        ["索引", "启动", "刷新", "延长", "解除", "时长"],
        ["开始", "到期", "解除完成", "剩余", "激活"],
      ];
    case "effect":
      return [
        ["执行", "值"],
        ["修改", "完成", "携值"],
      ];
    case "gate":
      return [
        ["执行", "条件"],
        ["是", "否"],
      ];
    case "split":
      return [["执行"], ["A", "B"]];
    case "join":
      return [["A", "B"], ["完成"]];
    case "source":
    case "target":
      return [["执行"], ["完成"]];
    default:
      return [["左", "右"], ["值"]];
  }
}
/** Check endpoint compatibility and preserve one supplier per scalar input per layer. */
export function validate(g: Graph) {
  if (g.version !== 3 || !g.layers.length || !g.units.length)
    throw Error("需要 V3 图层和实例");
  if (
    !Array.isArray(g.wires) ||
    !Array.isArray(g.blocks) ||
    g.layers.some(
      (l) =>
        !Array.isArray(l.off) ||
        !l.values ||
        !l.name ||
        !Object.values(l.values).every(Number.isFinite),
    ) ||
    g.units.some((u) => ![u.id, u.team, u.position].every(Number.isFinite))
  )
    throw Error("无效的图层或实例配置");
  const ids = new Set<string>();
  for (const b of g.blocks) {
    if (
      typeof b.id !== "string" ||
      typeof b.label !== "string" ||
      b.id.startsWith("group:") ||
      ids.has(b.id) ||
      !Object.hasOwn(titles, b.k) ||
      ![b.x, b.y, b.n].every(Number.isFinite) ||
      (b.beats && (!Array.isArray(b.beats) || !b.beats.every(Number.isFinite)))
    )
      throw Error("节点无效");
    ids.add(b.id);
  }
  if (
    new Set(g.layers.map((l) => l.name)).size !== g.layers.length ||
    new Set(g.units.map((u) => u.id)).size !== g.units.length ||
    g.units.some((u) => !g.layers.some((l) => l.name === u.layer))
  )
    throw Error("图层或实例无效");
  for (const b of g.blocks)
    if (
      b.k === "reference" &&
      !g.blocks.some((x) => x.id === b.ref && x.k === "state")
    )
      throw Error("状态引用需要有效的状态节点");
  const used = new Set<string>();
  for (const w of g.wires) {
    const a = g.blocks.find((b) => b.id === w.a),
      b = g.blocks.find((b) => b.id === w.b);
    if (
      !a ||
      !b ||
      !ports(a.k, a.beats)[1].includes(w.out) ||
      !ports(b.k)[0].includes(w.port) ||
      ids.has(w.id)
    )
      throw Error("端口无效");
    ids.add(w.id);
    const expected =
      w.port === "索引"
        ? "index"
        : w.port === "修改"
          ? "effect"
          : ["条件", "时长", "范围", "左", "右", "值"].includes(w.port)
            ? "value"
            : "trigger";
    if (
      mode(w.out) !== expected &&
      !(mode(w.out) === "pulse" && expected === "trigger")
    )
      throw Error("端口类型不匹配");
    if (expected === "index" || expected === "value")
      for (const l of g.layers)
        if (!l.off.includes(w.id)) {
          const key = JSON.stringify([l.name, b.id, w.port]);
          if (used.has(key)) throw Error("同一图层的数值端口只能接入一个来源");
          used.add(key);
        }
  }
}
/** Build a shared cast pipeline with two alternative damage paths. */
export function demo(): Graph {
  const blocks: Block[] = [],
    wires: Wire[] = [];
  /** Place a block on the initial canvas. */
  function put(
    id: string,
    k: Kind,
    label: string,
    x: number,
    y: number,
    n = 0,
    group?: string,
  ) {
    blocks.push({ id, k, label, x, y, n, group });
  }
  put("cast", "input", "范围攻击", 0, 0);
  put("tl", "timeline", "攻击时序", 160, 0, 6);
  put("self", "input", "自伤", 0, 400);
  put("instant", "timeline", "自伤时序", 160, 400, 0);
  put("origin", "tap", "施法 ID", 336, 176);
  put("atk", "state", "攻击力", 336, 288, 120);
  put("ratio", "constant", "倍率", 336, 384, 1);
  put("power", "mul", "攻击 × 倍率", 480, 304, 0, "威力");
  put("r", "register", "施法快照", 608, 224, 0, "威力");
  put("area", "space", "范围索敌", 496, 0, 4);
  put("avg", "div", "按人数分摊", 752, 96);
  put("share", "sample", "分摊采样", 896, 0);
  put("whole", "sample", "全额采样", 896, 208);
  put("own", "sample", "自伤采样", 896, 400);
  put("key", "tap", "作用 ID", 1040, 160);
  put("hit", "effect", "扣除生命", 1168, 64, -1);
  put("hp", "state", "生命", 1456, 96, 500);
  put("burn", "timer", "燃烧", 1184, 288, 90);
  put("tick", "effect", "到期伤害", 1344, 304, -1);
  put("dot", "constant", "余烬", 1184, 432, 15);
  /** Add an explicitly ordered connection. */
  function link(
    a: string,
    out: string,
    b: string,
    port: string,
    id = "w" + wires.length,
  ) {
    wires.push({ a, out, b, port, id });
  }
  link("cast", "执行", "tl", "启动", "attack");
  link("self", "执行", "instant", "启动");
  for (const id of ["tl", "instant"]) link(id, "开始", "origin", "执行");
  link("origin", "索引", "atk", "索引");
  link("origin", "继续", "r", "写入");
  link("atk", "值", "power", "左");
  link("ratio", "值", "power", "右");
  link("power", "值", "r", "值");
  link("tl", "到时", "area", "执行");
  link("area", "数量", "avg", "右");
  link("r", "值", "avg", "左");
  link("area", "命中", "share", "执行", "shared");
  link("area", "命中", "whole", "执行", "full");
  link("instant", "到时", "own", "执行");
  link("avg", "值", "share", "值");
  link("r", "值", "whole", "值");
  link("r", "值", "own", "值");
  for (const id of ["share", "whole", "own"]) link(id, "携值", "key", "执行");
  link("key", "继续", "hit", "执行");
  link("key", "索引", "hp", "索引");
  link("key", "索引", "burn", "索引");
  link("hit", "修改", "hp", "修改");
  link("hit", "完成", "burn", "启动", "ignite");
  link("burn", "到期", "tick", "执行");
  link("dot", "值", "tick", "值");
  link("tick", "修改", "hp", "修改");
  return {
    version: 3,
    blocks,
    wires,
    layers: [
      { name: "分摊", off: ["full", "ignite"], values: {} },
      { name: "灼烧", off: ["shared"], values: { atk: 80 } },
      {
        name: "守卫",
        off: ["shared", "ignite", "attack"],
        values: { atk: 30 },
      },
    ],
    units: ["分摊", "灼烧", "守卫", "守卫"].map((layer, i) => ({
      id: i + 1,
      layer,
      position: i,
      team: i < 2 ? 1 : 2,
    })),
  };
}
