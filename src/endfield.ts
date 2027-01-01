import { literalPort, type Graph, type Kind, type Block, type Wire } from "./model";

export const arts = ["电磁", "灼热", "寒冷", "自然"];
// Level 90 base ATK and HP, before equipment or combat modifiers.
const baseAttack = new Map([
  ["佩丽卡", 303], ["狼卫", 294], ["别礼", 332], ["洁尔佩塔", 329],
  ["陈千语", 297], ["黎风", 312], ["管理员", 319], ["骏卫", 321],
]);
const names = [...baseAttack.keys()];
const baseHealth = 5495;

/** Replace legacy defaults only, retaining custom stats, positions and newly added instances. */
export function upgradeRoster(g: Graph) {
  const oldRoster = g.units.length === 9 && [...names, "训练目标"].every((name,i) =>
    g.units.some(u => u.id === i+1 && u.layer === name && u.position === (i === 8 ? 3 : 0)
      && u.team === (i === 8 ? 2 : 1)));
  let changed = false;
  for (const layer of g.layers) {
    const atk = baseAttack.get(layer.name);
    if (atk === undefined || layer.values.生命 !== undefined) continue;
    if (layer.values.攻击力 === 100) {
      layer.values.攻击力 = atk;
      changed = true;
    }
    if (g.blocks.some(b => b.id === "生命" && b.n === 20000)) {
      layer.values.生命 = baseHealth;
      changed = true;
    }
  }
  if (changed && oldRoster) g.units = g.units.filter(u => u.id >= 5);
  return changed;
}
const actions = [
  ...arts.map((x) => x + "附着"),
  "击飞",
  "倒地",
  "猛击",
  "碎甲",
];
export const reactions = ["导电", "燃烧", "冻结", "腐蚀"];
export const targetId = 9;

/** Build an ordinary editable V3 graph. The engine has no game-specific handlers. */
export function originalEndfield(): Graph {
  const blocks: Block[] = [],
    wires: Wire[] = [];
  const paths: string[][] = names.map(() => []);
  let group = "",
    x = 0,
    y = 0;
  /** Lay out a section, keeping the underlying operations editable. */
  function section(label: string, col: number, row: number) {
    group = label;
    x = col * 1120;
    y = row * 960;
  }
  /** Place an atomic node relative to its section. */
  function node(
    id: string,
    k: Kind,
    label: string,
    i: number,
    j: number,
    n = 0,
  ) {
    blocks.push({ id, k, label, x: x + i * 138, y: y + j * 120, n, group });
    return id;
  }
  /** Encode port references as node.port while constructing the example. */
  function link(from: string, to: string, port = "执行", owner?: number) {
    const [a, out = "值"] = from.split(".");
    const id = "ef" + wires.length;
    wires.push({ id, a, out, b: to, port });
    if (owner !== undefined) paths[owner].push(id);
  }
  /** Add an explicit numeric parameter. */
  function num(id: string, n: number, i: number, j: number, label = id) {
    return node(id, "constant", label, i, j, n);
  }
  /** Wire a binary operator. */
  function op(
    id: string,
    k: "add" | "sub" | "mul" | "div" | "le",
    a: string,
    b: string,
    i: number,
    j: number,
  ) {
    node(id, k, id, i, j);
    link(a, id, "左");
    link(b, id, "右");
    return id;
  }
  /** Route a trigger according to a scalar predicate. */
  function gate(id: string, from: string, test: string, i: number, j: number) {
    node(id, "gate", id, i, j);
    if (from) link(from, id);
    link(test, id, "条件");
    return id;
  }
  /** Commit one indexed write and return the completion pin. */
  function write(
    id: string,
    from: string,
    to: string,
    value: string,
    i: number,
    j: number,
    mode = 0,
  ) {
    node(id, "effect", id, i, j, mode);
    if (from) link(from, id);
    if (value) link(value, id, "值");
    link(id + ".修改", to, "修改");
    return id + ".完成";
  }
  /** Capture a scalar before a later write can change it. */
  function save(id: string, from: string, value: string, i: number, j: number) {
    node(id, "register", id, i, j);
    if (from) link(from, id, "写入");
    link(value, id, "值");
    return id + ".完成";
  }
  /** Send a multiplier to the appropriate shared damage branch. */
  function damage(
    id: string,
    from: string,
    value: string,
    physical: boolean,
    i: number,
    j: number,
  ) {
    node(id, "sample", id, i, j);
    link(from, id);
    link(value, id, "值");
    link(id + ".携值", physical ? "物伤" : "术伤");
  }
  /** Refresh one actor-keyed timer. */
  function timer(
    id: string,
    from: string,
    duration: number,
    i: number,
    j: number,
    override?: string,
  ) {
    node(id, "timer", id, i, j, duration);
    link(from, id, "启动");
    if (override) link(override, id, "时长");
    return id;
  }
  /** Restart a per-target sequence, dropping ticks belonging to an older application. */
  function pulses(id: string, from: string, i: number, j: number) {
    node(id, "timeline", id, i, j, 30);
    blocks[blocks.length - 1].beats = Array.from(
      { length: 9 },
      (_, i) => (i + 2) * 30,
    );
    link(from, id, "停止");
    link(from, id, "启动");
    return id + ".到时";
  }
  section("技能与命中", 0, 1);
  actions.forEach((a, i) => {
    node("输入" + a, "input", a, 0, i * 0.9);
    link("输入" + a + ".执行", "索敌", "执行", i);
  });
  node("索敌", "space", "索敌", 2, 3, 5);
  node("来源", "signal", "发起者", 2, 5);
  node("攻击力", "state", "攻击力", 3, 5, 100);
  link("来源.源索引", "攻击力", "索引");
  node("命中", "tap", "命中对象", 3, 3);
  link("索敌.命中", "命中");
  const captured = save("攻击快照", "命中.继续", "攻击力", 4, 3);
  const one = num("基础倍率", 1, 4, 4);
  for (const [i, name] of actions.entries()) {
    const branch = node("施加" + name, "sample", name, 6, i * 0.9);
    link(captured, branch, "执行", i);
    link(one, branch, "值");
    link(branch + ".携值", i < 4 ? "术伤" : "物伤");
    link(
      branch + ".携值",
      i < 4 ? "原层数" : "检查冻结",
      i < 4 ? "写入" : "执行",
    );
  }
  section("法术附着", 1, 0);
  node("附着", "state", "附着类型", 1, 1);
  node("层数", "state", "附着层数", 1, 3);
  const start = save("原层数", "", "层数", 2, 3);
  node("属性", "state", "本次属性", 1, 0, 1);
  const free = gate(
    "无附着",
    start,
    op("空", "le", "原层数", num("零", 0, 2, 5), 3, 4),
    3,
    3,
  );
  link("来源.源索引", "属性", "索引");
  const diff = op("属性差", "sub", "属性", "附着", 2, 0);
  const same = gate(
    "同种",
    free + ".否",
    op("相同", "le", op("差平方", "mul", diff, diff, 3, 0), "零", 4, 0),
    4,
    2,
  );
  damage("法术爆发", same + ".是", num("爆发倍率", 0.8, 5, 0), false, 6, 0);
  const applied = write("附着写入", free + ".是", "附着", "属性", 4, 5);
  link(same + ".是", "附着写入");
  const limit = gate(
    "未满",
    applied,
    op("低于四层", "le", "原层数", num("叠层阈值", 3, 4, 6), 5, 6),
    5,
    5,
  );
  const stacked = write(
    "叠层",
    limit + ".是",
    "层数",
    num("每次叠层", 1, 5, 4),
    6,
    5,
    1,
  );
  timer("附着时限", stacked, 600, 7, 5);
  link(limit + ".否", "附着时限", "刷新");
  link(same + ".否", "附着时限", "解除");
  const clear = write("清空类型", "附着时限.到期", "附着", "零", 6, 3);
  link(same + ".否", "清空类型");
  write("清空层数", clear, "层数", "零", 7, 3);
  const level = op("反应级别", "add", "原层数", num("反应基准", 1, 5, 1), 6, 1);
  damage(
    "反应初伤",
    same + ".否",
    op("反应倍率", "mul", level, num("初伤系数", 0.8, 6, 2), 7, 2),
    false,
    7,
    1,
  );
  section("法术异常", 2, 0);
  const duration = op(
    "易伤时长",
    "mul",
    level,
    num("每级帧数", 180, 0, 4),
    1,
    4,
  );
  const bonus = op(
    "易伤幅度",
    "add",
    num("基础易伤", 0.08, 0, 6),
    op("层数增幅", "mul", "原层数", num("每层增幅", 0.04, 0, 7), 1, 7),
    2,
    6,
  );
  reactions.forEach((r, i) => {
    const trigger = node("触发" + r, "relay", r, 0, i);
    link(same + ".否", trigger, "执行", i);
    const store = write(
      "记录" + r,
      trigger + ".继续",
      node(r + "强度", "state", r + "强度", 3, i),
      i === 1 ? "灼烧倍率" : i === 2 ? "反应级别" : bonus,
      2,
      i,
    );
    timer(
      r,
      store,
      [360, 300, 180, 450][i],
      4,
      i,
      i === 0 ? duration : i === 2 ? "冻结时长" : undefined,
    );
  });
  op(
    "冻结时长",
    "mul",
    op("冻结秒数", "add", "原层数", num("冻结基准", 5, 1, 5), 2, 5),
    num("帧率", 30, 3, 5),
    4,
    5,
  );
  op("灼烧倍率", "mul", level, num("持续系数", 0.12, 5, 0), 5, 1);
  const dot = pulses("燃烧脉冲", "记录燃烧.完成", 5, 2);
  damage("燃烧伤害", dot, "燃烧强度", false, 7, 1);
  node("减抗", "state", "当前减抗", 6, 5);
  write("重置减抗", "记录腐蚀.完成", "减抗", num("重置", 0, 4, 4), 5, 4);
  link("腐蚀.到期", "重置减抗", "执行");
  const ramp = pulses("腐蚀脉冲", "记录腐蚀.完成", 5, 6);
  write(
    "加深腐蚀",
    ramp,
    "减抗",
    op("逐秒减抗", "div", "腐蚀强度", num("渐变秒数", 10, 4, 7), 5, 7),
    7,
    6,
    1,
  );

  section("破防与碎冰", 1, 2);
  gate("检查冻结", "", "冻结.激活", 0, 1);
  damage(
    "碎冰",
    "检查冻结.是",
    op("碎冰倍率", "mul", "冻结强度", num("碎冰系数", 1.2, 1, 0), 2, 0),
    true,
    3,
    0,
  );
  link("检查冻结.是", "冻结", "解除");
  node("破防", "state", "破防", 1, 4);
  const old = save("破防快照", "检查冻结.是", "破防", 2, 2);
  link("检查冻结.否", "破防快照", "写入");
  const first = gate(
    "首次破防",
    old,
    op("尚未破防", "le", "破防快照", num("清零", 0, 2, 5), 3, 4),
    3,
    2,
  );
  const more = gate(
    "可叠破防",
    first + ".是",
    op("破防上限", "le", "破防快照", num("破防阈值", 3, 4, 5), 4, 4),
    5,
    3,
  );
  write("叠破防", more + ".是", "破防", num("增加一层", 1, 5, 5), 6, 4, 1);
  const scale = op("消耗倍率", "add", "破防快照", "增加一层", 6, 6);
  section("物理异常", 2, 2);
  for (const [i, name] of actions.entries()) {
    if (i < 4) continue;
    const j = (i - 4) * 2;
    const branch = node("触发" + name, "relay", name, 0, j);
    link(first + ".否", branch, "执行", i);
    const factor = num(name + "系数", [1, 1.2, 1.5, 0.5][i - 4], 1, j + 1);
    damage(
      name + "伤害",
      branch + ".继续",
      i < 6 ? factor : op(name + "倍率", "mul", factor, scale, 2, j + 1),
      true,
      3,
      j,
    );
    if (i < 6) {
      link(branch + ".继续", "可叠破防");
      timer(name, branch + ".继续", i === 4 ? 36 : 45, 2, j);
      link(branch + ".继续", "累积失衡");
    } else {
      write(name + "消耗", branch + ".继续", "破防", "清零", 4, j);
    }
  }
  const armor = write(
    "记录碎甲",
    "触发碎甲.继续",
    node("物理易伤", "state", "物理易伤", 6, 6),
    op(
      "碎甲增幅",
      "add",
      num("起始增幅", 0.08, 4, 5),
      op("碎甲分层", "mul", "破防快照", num("每层碎甲", 0.04, 4, 7), 5, 7),
      5,
      5,
    ),
    5,
    6,
  );
  timer(
    "碎甲",
    armor,
    360,
    7,
    6,
    op("碎甲时长", "mul", scale, num("碎甲帧数", 180, 6, 4), 7, 5),
  );
  node("失衡值", "state", "失衡值", 6, 0);
  const stagger = write(
    "累积失衡",
    "",
    "失衡值",
    num("失衡增量", 25, 4, 1),
    5,
    0,
    1,
  );
  const stun = gate(
    "失衡判定",
    stagger,
    op("失衡上限", "le", num("阈值", 100, 5, 3), "失衡值", 6, 2),
    7,
    1,
  );
  timer(
    "失衡",
    write("清空失衡", stun + ".是", "失衡值", "清零", 7, 2),
    150,
    7,
    3,
  );
  section("伤害结算", 3, 1);
  node("信号", "signal", "本次倍率", 0, 3);
  const base = op("基础伤害", "mul", "攻击快照", "信号", 1, 3);
  const common = op("抗性区", "add", num("单位倍率", 1, 1, 6), "减抗", 2, 6);
  const raw = op("减抗后", "mul", base, common, 3, 3);
  for (const [i, id] of ["术伤", "物伤"].entries()) {
    const j = i * 4;
    const increase = op(
      id + "增幅",
      "mul",
      i ? "碎甲.激活" : "导电.激活",
      i ? "物理易伤" : "导电强度",
      1,
      j,
    );
    const adjusted = op(id + "增伤", "add", "单位倍率", increase, 2, j);
    node(id, "sample", id, 5, j + 1);
    link(op(id + "结算", "mul", raw, adjusted, 4, j + 1), id, "值");
  }
  node("生命", "state", "生命", 7, 3, 20000);
  link("命中.索引", "生命", "索引");
  write("扣除生命", "术伤.携值", "生命", "", 6, 3, -1);
  link("物伤.携值", "扣除生命");
  const layers = [...names, "训练目标"].map((name, i) => ({
    name,
    off: paths.flatMap((p, j) => (i === j ? [] : p)),
    values: { 属性: i + 1, 攻击力: baseAttack.get(name) ?? 0, ...(i === 8 ? {} : { 生命: baseHealth }) },
  }));
  const units = layers.map(({ name }, i) => ({
    id: i + 1,
    layer: name,
    team: i === 8 ? 2 : 1,
    position: i === 8 ? 3 : 0,
  }));
  return { version: 3, blocks, wires, layers, units };
}

/** Inline only unchanged example wiring. Preserve edited or layer-dependent operands. */
export function simplifyEndfield(g: Graph): Graph {
  const template = originalEndfield();
  const defaults = new Map(template.blocks.map(b => [b.id,b]));
  const expected = new Map(template.wires.map(w => [w.id, w]));
  const nodes = new Map(g.blocks.map(b => [b.id, b]));
  const removed = new Set<string>();
  const consumed = new Set<string>();
  for (const w of g.wires) {
    const source = nodes.get(w.a), target = nodes.get(w.b);
    const ref = expected.get(w.id);
    if (!ref || ref.a !== w.a || ref.b !== w.b || ref.port !== w.port || ref.out !== w.out ||
        source?.k !== "constant" || !target || target.fixed !== undefined ||
        target.k !== defaults.get(target.id)?.k ||
        source.label !== defaults.get(source.id)?.label ||
        source.n !== defaults.get(source.id)?.n || w.local ||
        g.layers.some(l => Object.hasOwn(l.values, source.id) || l.off.includes(w.id))) continue;
    const port = literalPort(target.k);
    if (!port || g.wires.some(other => other !== w && other.b === w.b && other.port === w.port)) continue;
    if (w.port !== port) {
      // Swap operands only where the corresponding inverse is exact.
      if (w.port !== "左" || !["le","add","mul"].includes(target.k)) continue;
      const right = g.wires.filter(other => other.b === w.b && other.port === "右");
      if (right.length !== 1 || nodes.get(right[0].a)?.k === "constant") continue;
      const originalRight = expected.get(right[0].id);
      if (originalRight?.a !== right[0].a || originalRight.b !== target.id || originalRight.port !== "右") continue;
      right[0].port = "左";
      if (target.k === "le") target.comparison = ({le:"ge",ge:"le",eq:"eq",lt:"gt",gt:"lt"} as const)[target.comparison??"le"];
    }
    target.fixed = source.n;
    removed.add(w.id);
    consumed.add(source.id);
  }
  g.wires = g.wires.filter(w => !removed.has(w.id));
  g.blocks = g.blocks.filter(b => !consumed.has(b.id) || g.wires.some(w => w.a === b.id || w.b === b.id));
  return g;
}

/** Keep named sample inputs separate and close to the consuming sockets. */
export function endfield(allOperators = false, legacyLayout = false): Graph {
  const g = simplifyEndfield(originalEndfield());
  if (!allOperators) g.units = g.units.filter(u => u.id >= 5);
  for (const b of g.blocks) {
    if (b.k !== "constant" || b.id === "基础倍率") continue;
    const links = g.wires.filter(w => w.a === b.id);
    if (links.length !== 1) continue;
    const target = g.blocks.find(n => n.id === links[0].b)!;
    if (target.k !== "sample") continue;
    b.x = target.x - 80;
    b.y = target.y + 18;
  }
  if (!legacyLayout) { upgradeDamage(g); mergeConsumption(g); }
  return g;
}

/** Convert only the example junctions that have no index consumers. */
export function upgradeRelays(g: Graph) {
  const ids = new Set([...reactions,...actions.slice(4)].map(name => "触发"+name));
  let changed = false;
  for (const b of g.blocks) {
    if (b.k !== "tap" || !ids.has(b.id) || g.wires.some(w => w.a === b.id && w.out === "索引")) continue;
    b.k = "relay";
    changed = true;
  }
  return changed;
}

/** Rewire the stock example in place, retaining existing wire IDs and layer edits. */
export function upgradeDamage(g: Graph) {
  /** Locate a saved example node independently of its label. */
  const node = (id: string) => g.blocks.find(b => b.id === id);
  const first = g.wires.find(w => w.a === "首次破防" && w.out === "是" && w.b === "可叠破防");
  let changed = false;
  if (first && node("叠破防")?.k === "effect") {
    first.b = "叠破防";
    changed = true;
  }
  /** A new continuation inherits the union of the paths that feed it. */
  function connect(a:string,out:string,b:string,port:string,feeds:Wire[]) {
    const id = "explicit-" + a + "-" + b;
    g.wires.push({id,a,out,b,port});
    for (const layer of g.layers) {
      for (const off of [layer.off,layer.receiveOff])
        if (off && feeds.every(w => off.includes(w.id))) off.push(id);
    }
  }
  const source = node("来源");
  const starts = g.wires.filter(w => w.b === "索敌" && w.port === "执行" && node(w.a)?.k === "input");
  if (source?.k === "signal" && starts.length && !g.wires.some(w => w.a === source.id && w.out !== "源索引")) {
    source.k = "tap";
    for (const w of g.wires) if (w.a === source.id) w.out = "索引";
    for (const w of starts) w.b = source.id;
    connect(source.id,"继续","索敌","执行",starts);
    changed = true;
  }
  const multiplier = node("信号");
  const base = node("基础伤害");
  const full = !!node("术伤");
  /** Collect incoming multiplier pulses in execution order. */
  const feeds = (id:string) => g.wires.filter(w => w.b === id && w.port === "执行" && w.out === "携值");
  const physical = feeds("物伤"), arts = feeds("术伤");
  if (multiplier?.k !== "signal" || !base || !physical.length ||
      g.wires.some(w => w.a === multiplier.id && w.b !== base.id)) return changed;
  const raw = g.wires.find(w => w.a === "减抗后" && w.b === "术伤结算");
  const resistance = node("减抗后");
  if (full && (!raw || !resistance || !arts.length)) return changed;
  multiplier.k = "register";
  for (const w of physical) Object.assign(w,{b:multiplier.id,port:"写入"});
  connect(multiplier.id,"完成","物伤","执行",physical);
  if (full && raw && resistance) {
    const spell = {...multiplier,id:"术伤倍率寄存",label:"术伤倍率",y:multiplier.y-240};
    const product = {...base,id:"术伤基础伤害",label:"术伤基础伤害",y:base.y-240};
    const reduced = {...resistance,id:"术伤减抗后",label:"术伤减抗后",y:resistance.y-240};
    g.blocks.push(spell,product,reduced);
    for (const w of arts) Object.assign(w,{b:spell.id,port:"写入"});
    connect(spell.id,"完成","术伤","执行",arts);
    connect(spell.id,"值",product.id,"右",arts);
    connect("攻击快照","值",product.id,"左",arts);
    connect(product.id,"值",reduced.id,"左",arts);
    connect("抗性区","值",reduced.id,"右",arts);
    raw.a = reduced.id;
    // Split legacy permissions only for the previously shared numeric inputs.
    const shared = g.wires.filter(w => w.b === base.id || w.b === resistance.id);
    for (const layer of g.layers) for (const off of [layer.off,layer.receiveOff]) {
      if (!off || physical.some(w => !off.includes(w.id))) continue;
      for (const w of shared) if (!off.includes(w.id)) off.push(w.id);
    }
  }
  return true;
}

/** Share the stock reset operation, leaving customized effects or extra branches untouched. */
export function mergeConsumption(g:Graph){
  const id="消耗破防", junction="破防消耗分接";
  const names=["猛击消耗","碎甲消耗"];
  const nodes=g.blocks.filter(b=>names.includes(b.id));
  if(nodes.length!==2 || g.blocks.some(b=>b.id===id) ||
    nodes.some(b=>b.k!=="effect" || b.fixed!==0 || b.n!==0 || b.label!==b.id) ||
    g.layers.some(l=>names.some(name=>l.values[name]!==undefined && l.values[name]!==0)))return false;
  const relay=g.blocks.find(b=>b.id===junction);
  const trunk=g.wires.find(w=>w.a===junction && w.b==="破防" && w.out==="修改");
  const old=new Set([...names,junction]);
  const links=g.wires.filter(w=>old.has(w.a)||old.has(w.b));
  if(links.length!==(relay?5:4) || (relay && (relay.k!=="relay" || !trunk)))return false;
  const inputs:Wire[]=[],writes:Wire[]=[];
  for(const name of names){
    const input=links.find(w=>w.b===name && w.port==="执行" && w.a==="触发"+name.slice(0,2));
    const write=links.find(w=>w.a===name && w.out==="修改" && w.b===(relay?junction:"破防"));
    if(!input || !write)return false;
    inputs.push(input);
    writes.push(write);
  }
  const output=trunk??writes[0];
  for(const layer of g.layers){
    for(const off of [layer.off,layer.receiveOff]){
      if(!off)continue;
      const disabled=writes.map(w=>off.includes(w.id) || !!trunk && off.includes(trunk.id));
      inputs.forEach((w,i)=>{if(disabled[i] && !off.includes(w.id))off.push(w.id);});
      const keep=off.filter(key=>!writes.some(w=>w.id===key) && key!==output.id);
      if(disabled.every(Boolean))keep.push(output.id);
      off.splice(0,off.length,...keep);
    }
    for(const name of old)delete layer.values[name];
  }
  const reset=nodes.find(b=>b.id===names[0])!;
  g.blocks=g.blocks.filter(b=>!old.has(b.id) || b===reset);
  reset.id=reset.label=id;
  for(const w of inputs)w.b=id;
  g.wires=g.wires.filter(w=>!writes.includes(w) || w===output);
  output.a=id;
  delete output.start;
  delete output.end;
  delete g.consumptionMerged;
  return true;
}
