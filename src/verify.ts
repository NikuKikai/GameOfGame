import {acceptsLink,cornerRole,reconnectJunction,migrateCorners,corners,resolveLink} from "./view/junction";
import {removeUnusedSignals} from "./physicalExample";
import {body,place,regions,placement} from "./view/frames";
import { physicalExample } from "./physicalExample";
import { activeRoutes, preparePermissions, idViews, pinKey, emphasis } from "./activeRoutes";
import { boundary, sideSocket, specialOutline } from "./view/geometry";
import { endfield, upgradeDamage, upgradeRoster, originalEndfield, simplifyEndfield, reactions, targetId } from "./endfield";
import { route, separate } from "./view/route";
import { upgradeCastSnapshot,rangeIndex,validLimits,demo, blockPorts, validate, type Graph } from "./model";
import { Engine } from "./runtime";
/** Fail with the violated simulation invariant. */
function check(ok: boolean, label: string) {
  if (!ok) throw Error(label);
}
const g = demo();
const e = new Engine(g);
check(
  e.inputs(1).length === 2 &&
    e
      .inputs(3)
      .map((b) => b.id)
      .join() === "self",
  "template input filter",
);
const a = e.fire("cast", 1);
e.dictionary("atk").set(1, 300);
e.fire("cast", 2);
e.step(6);
check(e.snapshot("r", a) === 120, "cast snapshot");
for (const id of [3, 4]) {
  check(e.dictionary("hp").get(id) === 360, "concurrent damage");
  check(e.remaining("burn", id) === 90, "per target timer");
}
e.step(6);
e.fire("cast", 2);
e.step(90);
check(e.dictionary("hp").get(3) === 280, "refresh cancelled old expiration");
e.step(6);
check(e.dictionary("hp").get(3) === 265, "one expiration");
const clone: Graph = JSON.parse(JSON.stringify(g));
clone.blocks.reverse();
clone.blocks.forEach((b) => {
  b.x = 0;
  b.group = "test";
});
const other = new Engine(clone);
other.fire("cast", 1);
other.step(6);
check(other.dictionary("hp").get(3) === 440, "layout independent");
clone.wires.push({
  id: "duplicate",
  a: "atk",
  out: "值",
  b: "avg",
  port: "左",
});
let rejected = false;
try {
  validate(clone);
} catch {
  rejected = true;
}
check(rejected, "ambiguous scalar");
const parallel = demo();
parallel.blocks.push(
  ...(["split", "join"] as const).map((k) => ({
    k,
    id: k,
    label: k,
    n: 0,
    x: 0,
    y: 0,
  })),
);
parallel.wires = [
  ["cast", "执行", "split", "执行"],
  ["split", "A", "join", "A"],
  ["split", "B", "tl", "启动"],
  ["tl", "到时", "join", "B"],
  ["join", "完成", "tick", "执行"],
  ["dot", "值", "tick", "值"],
  ["tick", "修改", "hp", "修改"],
].map(([a, out, b, port], i) => ({ a, out, b, port, id: "p" + i }));
const f = new Engine(parallel);
f.fire("cast", 1);
f.fire("cast", 1);
f.step(5);
check(f.dictionary("hp").get(1) === 500, "early join");
f.step();
check(f.dictionary("hp").get(1) === 470, "isolated joins");
const timeline = demo();
timeline.blocks.find((b) => b.id === "tl")!.beats = [9, 3];
const scheduled = new Engine(timeline);
scheduled.fire("cast", 1);
scheduled.step(9);
check(
  scheduled.log
    .filter((t) => t.node === "tl")
    .reverse()
    .map((t) => t.frame + t.text.split(" · ")[1])
    .join(",") === "0开始,3到时,3分拍2,6到时,6主拍,9到时,9分拍1,9结束",
  "independent timeline outputs",
);
const mixed = new Engine(preparePermissions(demo()));
mixed.fire("cast", 1);
mixed.fire("cast", 2);
mixed.dictionary("atk").set(1, 75);
mixed.g.layers[0].receiveOff = mixed.g.wires.map(w => w.id);
mixed.fire("self", 1);
mixed.fire("self", 2);
const life = mixed.dictionary("hp");
check(
  life.get(1) === 425 && life.get(2) === 420,
  "self hit samples current attack",
);
mixed.step(6);
check(
  life.get(3) === 360 && life.get(4) === 360,
  "shared route preserves both snapshots",
);
check(
  mixed.remaining("burn", 2) === 84 && mixed.remaining("burn", 3) === 90,
  "independent timers",
);
mixed.step(84);
check(life.get(2) === 405 && life.get(3) === 360, "self expiration");
mixed.step(6);
check(life.get(3) === 345 && life.get(4) === 345, "area expiration");
const aliases = demo();
aliases.blocks.push(
  {
    id: "alias",
    k: "reference",
    ref: "hp",
    label: "source hp",
    n: 0,
    x: 0,
    y: 0,
  },
  { id: "sig", k: "signal", label: "source", n: 0, x: 0, y: 0 },
);
aliases.wires.push({
  a: "sig",
  out: "源索引",
  b: "alias",
  port: "索引",
  id: "sourceIndex",
});
const view = new Engine(aliases);
view.fire("cast", 1);
view.step(6);
const hit = view.log.find((x) => x.node === "hit")!.c;
check(
  view.dictionary("alias") === view.dictionary("hp"),
  "identity of state dictionary",
);
check(
  view.read("alias", hit) === 500 && view.read("hp", hit) === 440,
  "two indices in one event",
);
const empty = new Engine(demo(), () => []);
empty.fire("cast", 1);
empty.step(6);
check(empty.dictionary("hp").get(3) === 500, "zero hits skip division");
console.log("Indexed graph execution checks passed");

/** Check distinct paths, tangents and tip alignment on a shared reverse input. */
const sources = ["a", "b", "c"];
const bundle = separate(
  sources.map((id) => ({ id, source: id, target: "z", targetHandle: "执行" })),
  sources.map((id, i) => ({ id, data: {}, position: { x: 200, y: i * 8 } })),
);
const routes = bundle.map((edge, i) =>
  route(
    {
      sourceX: 206,
      sourceY: i * 8,
      targetX: -6,
      targetY: 0,
      sourcePosition: "right",
      targetPosition: "left",
    } as Parameters<typeof route>[0],
    edge.data.lanes,
  ),
);
check(
  new Set(routes.map((r) => r.stem)).size === 3,
  "distinct incoming angles",
);
check(new Set(routes.map((r) => r.y)).size === 3, "separate reverse lanes");
check(
  routes.every((r) =>
    r.path.endsWith(r.arrow.split(" L")[0].replace("M", "L")),
  ),
  "arrow tip alignment",
);

/** Apply the only enabled example action for each selected operator. */
function combo(...actors: number[]) {
  const sim = new Engine(JSON.parse(JSON.stringify(preparePermissions(endfield(true)))));
  for (const actor of actors) sim.fire(sim.inputs(actor)[0].id, actor);
  return sim;
}
for (let i = 1; i <= 4; i++) {
  for (let j = 1; j <= 4; j++) {
    const sim = combo(i, i, j);
    check(
      sim.dictionary("层数").get(targetId) === (i === j ? 3 : 0),
      "reaction consumption",
    );
    if (i !== j)
      check(
        sim.remaining(reactions[j - 1], targetId) > 0,
        "second element determines reaction",
      );
  }
}
const capped = combo(1, 1, 1, 1, 1);
check(capped.dictionary("层数").get(9) === 4, "infliction cap");
capped.step(599);
capped.fire("输入电磁附着", 1);
capped.step();
check(capped.remaining("附着时限", 9) === 599, "refresh at cap");
capped.step(599);
check(capped.dictionary("附着").get(9) === 0, "expire");
const frozen = combo(1, 3, 5);
check(
  !frozen.remaining("冻结", 9) && Math.abs(frozen.dictionary("生命").get(9)! - (20000 - 303 - 332 * 2.6 - 297 * 3.4)) < 1e-6,
  "shatter on first physical",
);
check(
  frozen.dictionary("破防").get(9) === 1 && !frozen.remaining("击飞", 9),
  "first hit only vulnerable",
);
const burst = combo(7, 5, 6, 5, 6, 8);
check(
  burst.dictionary("破防").get(9) === 0 &&
    burst.remaining("碎甲", 9) === 900 &&
    burst.remaining("失衡", 9) === 150,
  "consume four and stagger",
);
const burning = combo(1, 2);
burning.step(15);
burning.fire("输入电磁附着", 1);
burning.fire("输入灼热附着", 2);
const health = burning.dictionary("生命").get(9)!;
burning.step(300);
check(
  Math.abs(health - burning.dictionary("生命").get(9)! - 294 * 0.24 * 10) < 1e-6 && !burning.jobs.length,
  "ten ticks after refresh",
);
const corrosion = combo(1, 4);
corrosion.step(300);
check(
  Math.abs(corrosion.dictionary("减抗").get(9)! - 0.12) < 1e-6,
  "corrosion ramp",
);
corrosion.step(150);
check(corrosion.dictionary("减抗").get(9) === 0, "corrosion expiry");
console.log("Endfield checks passed");

// Check the signed distance from each socket center to the outer contour.
const timerOutline = specialOutline("timer");
for (const side of ["left", "right"] as const) {
  const count = side === "left" ? 6 : 5;
  for (let i = 0; i < count; i++) {
    const {x, y} = sideSocket(timerOutline, side, i, count);
    const distance = Math.hypot(Math.abs(x - 40) - 15, Math.max(0, Math.abs(y - 40) - 15));
    check(Math.abs(distance - 25) < 1e-8, "timer port on outer contour");
  }
}
const op = boundary({width:36, height:36, radius:18, outset:0}, "left", 11);
check(Math.abs(Math.hypot(op.x - 18, op.y - 18) - 18) < 1e-8, "operator port on circle");
const statePort = boundary({width:60, height:32, radius:16, outset:0}, "right", 8);
check(Math.abs(Math.hypot(statePort.x - 44, 8) - 16) < 1e-8, "state port on capsule");
check(boundary({width:36, height:36, radius:10, outset:1}, "top", 18).y === -1, "outer stroke");

// Move a measured blocker across both axes and check that the arc returns to its chord.
for (const vertical of [false, true]) {
  const ports = {
    sourceX: vertical ? 0 : 6, sourceY: vertical ? 6 : 0,
    targetX: vertical ? 0 : 394, targetY: vertical ? 394 : 0,
    sourcePosition: vertical ? "bottom" : "right",
    targetPosition: vertical ? "top" : "left",
  } as Parameters<typeof route>[0];
  const edges = [{id:"link",source:"one",target:"two"}];
  const blocker = {id:"wall", data:{}, measured:{width:64,height:64},
    position:vertical ? {x:-32,y:168} : {x:168,y:-32}};
  const around = route(ports, separate(edges,[blocker])[0].data.lanes);
  check(Math.abs(vertical ? around.x : around.y) > 39, "arc clears blocker");
  blocker.position = {x:600,y:600};
  const clear = route(ports, separate(edges,[blocker])[0].data.lanes);
  check((vertical ? clear.x : clear.y) === 0, "clear chord after drag");
  const pair = separate([...edges,{...edges[0],id:"parallel"}],[]);
  const offsets = pair.map(e => route(ports,e.data.lanes));
  check(vertical ? offsets[0].x * offsets[1].x < 0 : offsets[0].y * offsets[1].y < 0,
    "parallel edges fan to opposite sides");
}
console.log("Arc routing checks passed");

// Preserve the edited layout and layer-dependent sources during the example upgrade.
const saved = originalEndfield();
saved.blocks.find(b => b.id === "失衡上限")!.x = 789;
saved.layers[0].values["单位倍率"] = 2;
const upgraded = simplifyEndfield(saved);
validate(upgraded);
const threshold = upgraded.blocks.find(b => b.id === "失衡上限")!;
check(threshold.x === 789 && threshold.comparison === "ge" && threshold.fixed === 100, "layout and reversed comparison");
check(upgraded.blocks.some(b => b.id === "单位倍率"), "preserve layer overrides");
check(!blockPorts(threshold)[0].includes("右"), "hide fixed operand");
delete threshold.fixed;
check(blockPorts(threshold)[0].includes("右"), "restore external operand");
const clean = endfield(true);
check(!clean.blocks.some(b => b.id === "单位倍率"), "inline shared unit multipliers");
check(clean.wires.filter(w => w.a === "基础倍率").length === 8, "keep sample source");
check(clean.blocks.find(b => b.id === "清空层数")?.fixed === 0, "zero is a literal");
const oldEngine = new Engine(originalEndfield()), newEngine = new Engine(clean);
for (const actor of [1,1,2,3,4,5,5,6,5,6,7,8,4,2,3,6]) {
  for (const sim of [oldEngine, newEngine]) {
    sim.fire(sim.inputs(actor)[0].id, actor);
    sim.step(30);
  }
  for (const b of clean.blocks.filter(n => n.k === "state"))
    check(oldEngine.dictionary(b.id).get(targetId) === newEngine.dictionary(b.id).get(targetId), "inline parity " + b.id);
}
console.log("Inline operand checks passed");

// Compare layer reachability with real passages, including delayed effects and shared state.
const projections = clean.layers.map(l => activeRoutes(clean, l));
for (const [i, active] of projections.entries()) {
  const feeds = clean.wires.filter(w => w.a === "基础倍率" && active.has(w.id));
  check(feeds.length === (i < 8 ? 1 : 0), "single active base multiplier");
  if (i === 8) {
    check(active.size === 0, "idle training target");
    continue;
  }
  const action = newEngine.inputs(i+1)[0].label;
  check(feeds[0].b === "施加" + action, "correct sample for " + action);
  check(clean.wires.every(w => !active.has(w.id) || !w.a.startsWith("施加") ||
    w.a === feeds[0].b), "other sample outputs are inactive");
  check(clean.wires.some(w => active.has(w.id) && w.a === "冻结" && w.out === "激活") === (i >= 4),
    "only physical attacks read freeze");
  check(clean.wires.some(w => active.has(w.id) && w.b === "冻结" && w.port === "启动") === (i === 2),
    "reading freeze does not start it");
}
for (let a = 1; a <= 8; a++) for (let b = 1; b <= 8; b++) {
  const sim = combo(a,b,b);
  sim.step(700);
  for (const p of sim.passages)
    check(projections[p.source-1].has(p.wire), "missed active wire " + p.wire);
}
const baseline = demo();
for (const layer of baseline.layers) {
  const selected = activeRoutes(baseline, layer);
  check(baseline.wires.some(w => selected.has(w.id) && w.a === "dot") === (layer.name === "灼烧"),
    "inactive timer branch is dimmed");
}
console.log("Layer reachability checks passed");

// Check the compact teaching graph against the full physical routes.
const lesson = preparePermissions(physicalExample());
validate(lesson);
check(lesson.blocks.length < clean.blocks.length*0.56, "compact example size");
check(new Set(lesson.blocks.map(b => [b.x,b.y].join())).size === lesson.blocks.length, "unique teaching positions");
for (const first of [5,6,7,8]) for (const next of [5,6,7,8]) {
  const small = new Engine(lesson), full = new Engine(clean);
  for (const id of [first,next,5,6,6,5,8,7,first]) {
    for (const sim of [small, full]) {
      check(sim.inputs(id).length === 1, "physical input");
      sim.fire(sim.inputs(id)[0].id,id);
      sim.step(15);
    }
    for (const key of ["生命","破防","失衡值","物理易伤"])
      check(small.dictionary(key).get(9) === full.dictionary(key).get(9),"physical parity "+key);
    for (const key of ["击飞","倒地","失衡","碎甲"])
      check(small.remaining(key,9) === full.remaining(key,9),"timer parity "+key);
  }
}
const ice = new Engine(lesson);
check(ice.inputs(9)[0].id === "预置冻结","freeze setup");
ice.fire("预置冻结",9);
check(ice.remaining("冻结",9) === 180,"prepared freeze");
ice.fire("输入击飞",5);
check(!ice.remaining("冻结",9) && Math.abs(ice.dictionary("生命").get(9)! - (20000 - 297 * 3.4)) < 1e-6 && ice.dictionary("破防").get(9) === 1,"shatter on first hit");
console.log("Physical example checks passed");

for (const graph of [endfield(), physicalExample()]) {
  const sim = new Engine(graph);
  check(graph.units.map(u => u.layer).join() === "陈千语,黎风,管理员,骏卫,训练目标", "physical starting roster");
  for (const [i,atk] of [297,312,319,321,0].entries()) {
    check(sim.dictionary("攻击力").get(i+5) === atk, "level 90 ATK");
    check(sim.dictionary("生命").get(i+5) === (i===4 ? 20000 : 5495), "level 90 HP");
  }
}
const legacy = endfield(true);
for (const l of legacy.layers) {
  delete l.values.生命;
  if (l.name !== "训练目标") l.values.攻击力 = 100;
}
legacy.layers[4].values.攻击力 = 456;
check(upgradeRoster(legacy) && legacy.units.length === 5, "legacy roster");
check(legacy.layers[4].values.攻击力 === 456 && legacy.layers[4].values.生命 === 5495, "keep edited ATK");
legacy.units.push({id:10,layer:"佩丽卡",team:1,position:0});
const added = new Engine(legacy);
check(!upgradeRoster(legacy) && added.dictionary("攻击力").get(10) === 303 && added.inputs(10).length === 1, "add caster from template");
console.log("Roster checks passed");

// Distinguish state ownership from a read dependency without requiring a target instance.
for (const graph of [physicalExample(), endfield()]) {
  preparePermissions(graph);
  const layerFor = (name: string) => graph.layers.find(l => l.name === name)!;
  const admin = idViews(graph,layerFor("管理员"));
  const guard = idViews(graph,layerFor("骏卫"));
  const targetLayer = layerFor("训练目标");
  const victim = idViews(graph,targetLayer);
  const start = graph.wires.find(w => w.b === "碎甲" && w.port === "启动")!;
  const read = graph.wires.find(w => w.a === "碎甲" && w.out === "激活")!;
  check(!admin.use.bodies.has("碎甲") && !admin.use.wires.has(start.id), "no external breach write");
  check(admin.use.ports.has(pinKey("碎甲","output","激活")) && admin.use.wires.has(read.id), "external breach read");
  check(admin.receive.bodies.has("碎甲") && admin.receive.wires.has(start.id), "administrator accepts breach");
  check(guard.use.bodies.has("碎甲") && guard.use.wires.has(start.id), "guard applies breach");
  check(emphasis(guard,"receive","wires",start.id) === 1 && emphasis(guard,"use","wires",start.id) === 1, "overlap");
  for (const id of ["生命","扣除生命","失衡","击飞","倒地","碎甲"])
    check(victim.receive.bodies.has(id), "receiver sees " + id);
  check(!victim.receive.bodies.has("输入击飞") && !victim.use.bodies.has("碎甲"), "no attack for target");
  targetLayer.receiveOff!.push(start.id);
  const immune = new Engine(graph);
  immune.fire("输入击飞",5);
  immune.fire("输入碎甲",8);
  check(!immune.remaining("碎甲",9) && immune.dictionary("生命").get(9)! < 20000,"receiver gate");
  check(!idViews(graph,targetLayer).receive.wires.has(start.id), "disabled incoming route");
  check(!idViews(graph,targetLayer).receive.bodies.has("碎甲"), "a read alone does not apply a timer");
  check(emphasis(admin,"use","wires",start.id) === 0.35, "opposite permission");
  check(emphasis(idViews(graph,targetLayer),"all","wires",start.id) === 0.1, "both disabled");
  targetLayer.receiveOff!.pop();
  layerFor("骏卫").receiveOff!.push(start.id);
  const caster = new Engine(graph);
  caster.fire("输入击飞",5);
  caster.fire("输入碎甲",8);
  check(caster.remaining("碎甲",9) > 0, "receiving gate independent of casting");
  layerFor("骏卫").off = graph.wires.filter(w => w.id !== start.id).map(w => w.id);
  preparePermissions(graph);
  graph.units = [];
  check(idViews(graph,layerFor("骏卫")).use.wires.has(start.id),"edit without units");
}
console.log("ID view checks passed");

// A relay forwards each event unchanged and fans out in wire order.
const routed = physicalExample();
check(routed.blocks.find(b => b.id === "触发猛击")?.k === "relay", "smash uses a signal relay");
check(routed.blocks.find(b => b.id === "命中")?.k === "tap", "hit preserves its index");
const smash = new Engine(routed);
for (const damage of [319,1276]) {
  const before = smash.dictionary("生命").get(9)!;
  smash.fire("输入猛击",7);
  check(before - smash.dictionary("生命").get(9)! === damage,"smash damage");
}
check(smash.dictionary("破防").get(9) === 0, "relay also consumes stacks");
const shared = demo();
shared.blocks.push({id:"relay", k:"relay",label:"relay",x:0,y:0,n:0});
for (const w of shared.wires) if (w.b === "key") w.b = "relay";
shared.wires.push({id:"through",a:"relay",out:"继续",b:"key",port:"执行"});
const via = new Engine(shared);
via.fire("self",1);
via.fire("cast",1);
via.step(6);
check(via.dictionary("hp").get(1) === 380 && via.dictionary("hp").get(3) === 440, "merge preserves payload");
console.log("Relay checks passed");

// Verify explicit dataflow and one-time conversion of saved examples.
const migrated = preparePermissions(endfield(true,true));
check(upgradeDamage(migrated) && !upgradeDamage(migrated),"upgrade once");
validate(migrated);
const replay = new Engine(migrated);
const reference = new Engine(originalEndfield());
for (const actor of [5,5,5,5,5,8,1,2,3,4,7]) {
  for (const sim of [replay,reference]) sim.fire(sim.inputs(actor)[0].id,actor);
  check(replay.dictionary("生命").get(9) === reference.dictionary("生命").get(9),"saved damage parity");
}
const firstHit = new Engine(lesson);
firstHit.fire("输入击飞",5);
const limit=lesson.wires.find(w=>w.a==="破防分段" && w.out==="区间2" && w.b!=="破防后")!;
check(!firstHit.passages.some(p=>p.wire===limit.id),"no repeat stack on first hit");
firstHit.fire("输入击飞",5);
check(firstHit.passages.some(p=>p.wire===limit.id),"repeat stacks when below cap");
check(!lesson.blocks.some(b => b.k === "signal"),"no implicit context reads");
check(lesson.wires.some(w => w.b === "信号" && w.port === "写入"),"explicit multiplier");

// Test layout transactions independently of pointer sampling or browser zoom.
const layoutDoc=physicalExample();
const areas=regions(layoutDoc.blocks.map(b=>({id:b.id,data:{b},position:b})),layoutDoc.frames);
const mark=layoutDoc.blocks.find(b=>b.id==="破防后")!;
const area=areas.find(f=>f.name==="破防")!;
const outside={...body(mark),x:Math.min(...areas.map(f=>f.rect.x))-100};
const inside={...outside,x:area.rect.x+10,y:area.rect.y+10};
check(place(layoutDoc,areas,new Map([[mark.id,inside]])) && mark.group===area.name,"enter frame");
check(!place(layoutDoc,areas,new Map([[mark.id,{...inside,x:area.rect.x-10}]])) && mark.x===inside.x,"rollback boundary");
check(place(layoutDoc,areas,new Map([[mark.id,outside]])) && !mark.group,"exit frame");
check(placement([...areas,{...area,name:"copy"}],new Map(),area.name).invalid.has(area.name),"overlap");
for(const f of areas) check(!placement(areas,new Map(layoutDoc.blocks.map(b=>[b.id,body(b)])),f.name).invalid.size,"default region "+f.name);
console.log("Layout checks passed");

// Preserve connected legacy readers and remove only unused stagger readers.
const legacySignals=physicalExample();
legacySignals.blocks.push(...["idle","linked"].map(id=>({id,k:"signal" as const,label:"信号值",group:"失衡",x:0,y:0,n:0})));
legacySignals.wires.push({id:"legacy-read",a:"linked",out:"值",b:"索敌",port:"范围"});
check(removeUnusedSignals(legacySignals) && !removeUnusedSignals(legacySignals),"one-time signal cleanup");
check(legacySignals.blocks.some(b=>b.id==="linked") && !legacySignals.blocks.some(b=>b.id==="idle"),"keep connected readers");
validate(legacySignals);

// Reading an indexed scalar lights its body; spawning must not reset active effects.
check(adminView().use.bodies.has("攻击力"), "attack value visible");
/** Inspect the edited physical template without a running actor. */
function adminView(){return idViews(lesson,lesson.layers.find(l=>l.name==="管理员")!);}
const growing=new Engine(physicalExample());
growing.fire("输入击飞",5);
growing.fire("输入碎甲",8);
growing.step(15);
const remaining=growing.remaining("碎甲",9);
growing.addUnit({id:10,layer:"管理员",team:1,position:0});
check(remaining>0 && growing.frame===15 && growing.remaining("碎甲",9)===remaining && growing.dictionary("攻击力").get(10)===319,"live spawn");

// Physical sockets never replace logical ports in the runtime document.
const junctionGraph=physicalExample();
/** Look up endpoints in the sample used for connection tests. */
function endpoint(id:string){return junctionGraph.blocks.find(b=>b.id===id)!;}
for(const side of corners){
  const outbound=resolveLink({source:"破防后",sourceHandle:side,target:"触发猛击",targetHandle:"left"},endpoint);
  check(outbound?.start===side && outbound.end==="left" && outbound.out==="继续" && outbound.port==="执行","junction to junction");
  const incoming=resolveLink({source:"破防分段",sourceHandle:"区间2",target:"破防后",targetHandle:side},endpoint);
  const reversed=resolveLink({target:"破防分段",targetHandle:"区间2",source:"破防后",sourceHandle:side},endpoint);
  check(incoming?.end===side && JSON.stringify(reversed)===JSON.stringify(incoming),"junction incoming "+side);
  const value=resolveLink({source:"消耗倍率分接",sourceHandle:side,target:"猛击倍率",targetHandle:"in:左"},endpoint);
  check(value?.port==="左" && value.out==="值" && value.start===side,"scalar corner "+side);
}
check(!resolveLink({source:"破防分段",sourceHandle:"区间2",target:"基础倍率",targetHandle:"值"},endpoint),"reject output to output");
check(!migrateCorners(junctionGraph),"default junctions already have fixed corners");
const legacyWire=junctionGraph.wires.find(w=>w.a==="消耗倍率分接")!;
const originalCorner="right";
endpoint(legacyWire.b).x=endpoint(legacyWire.a).x+500;
endpoint(legacyWire.b).y=endpoint(legacyWire.a).y;
delete legacyWire.start;
check(migrateCorners(junctionGraph) && legacyWire.start===originalCorner,"restore old corner");
endpoint(legacyWire.a).x+=3000;
endpoint(legacyWire.b).y-=6000;
validate(junctionGraph);
check(!migrateCorners(junctionGraph) && legacyWire.start===originalCorner,"moving either endpoint keeps the saved corner");
const entry=junctionGraph.wires.find(w=>w.a==="破防分段" && w.b==="破防后")!;
const retry=resolveLink({source:"破防后",sourceHandle:"right",target:"破防分段",targetHandle:"区间2"},endpoint)!;
const beforeRetry=structuredClone(junctionGraph);
check(reconnectJunction(junctionGraph,retry) && entry.end==="right","move existing destination corner");
beforeRetry.wires.find(w=>w.id===entry.id)!.end="right";
check(JSON.stringify(beforeRetry)===JSON.stringify(junctionGraph),"keep sequence, id and permissions");
check(!reconnectJunction(junctionGraph,{...retry,out:"区间1"}),"keep distinct source outputs");
const movedGraph=structuredClone(junctionGraph);
const between=movedGraph.wires.find(w=>w.a==="破防后" && w.b==="触发猛击")!;
check(reconnectJunction(movedGraph,{...between,start:"top"}) && between.start==="top","replace junction origin");
const intoNode=movedGraph.wires.find(w=>w.a==="击飞倒地分接" && w.b==="击飞")!;
check(reconnectJunction(movedGraph,{...intoNode,start:"left"}) && intoNode.start==="left","replace output to ordinary node");
check(movedGraph.wires.length===junctionGraph.wires.length,"rerouting never duplicates a wire");
check(cornerRole(junctionGraph.wires,"破防后","bottom")==="output","fixed output");
check(!acceptsLink(junctionGraph.wires,{...retry,end:"bottom"}),"no incoming at output");
check(!acceptsLink(junctionGraph.wires,{...retry,a:"破防后",start:"right"}),"no outgoing at input");
check(acceptsLink(junctionGraph.wires,retry),"same direction allowed");
check(cornerRole(junctionGraph.wires.filter(w=>w.id!==entry.id),"破防后","right")==="free","release corner");
check(!validLimits([]) && !validLimits([0,1,1]) && !validLimits([1,0]),"strict bounds");
for(const [v,i] of [[-1,-1],[0,0],[0.99,0],[1,1],[3.99,1],[4,2],[12,2]])
  check(rangeIndex([0,1,4],v)===i,"left inclusive "+v);
console.log("Junction checks passed");

// A shared trunk must preserve the originating operator and the resolved actor.
const joined=demo();
for(const id of ["effects","via","keys"])
  joined.blocks.push({id,label:id,k:"relay",x:0,y:0,n:0});
for(const w of joined.wires){
  if(w.b==="hp")w.b=w.port==="修改"?"effects":"keys";
}
joined.wires.push(
  {id:"mid",a:"effects",out:"继续",b:"via",port:"执行"},
  {id:"apply",a:"via",out:"继续",b:"hp",port:"修改"},
  {id:"lookup",a:"keys",out:"继续",b:"hp",port:"索引"},
);
joined.blocks.find(b=>b.id==="tick")!.n=1;
const combined=new Engine(joined);
combined.fire("cast",2);
combined.step(6);
const afterHit=combined.dictionary("hp").get(3)!;
check(afterHit===420,"effect relay preserves subtraction");
combined.step(90);
check(combined.dictionary("hp").get(3)===afterHit+15,"same relay preserves addition");
joined.wires.push({id:"bad",a:"cast",out:"执行",b:"effects",port:"执行"});
let blocked=false;
try{validate(joined);}catch(err){blocked=String(err).includes("同一种类型");}
check(blocked,"reject mixed junction chain");
for(const graph of [physicalExample(),endfield()]){
  const inputs=graph.wires.filter(w=>w.b==="消耗破防");
  check(inputs.length===(graph.bundled?1:2) && ["管理员","骏卫"].every(name=>inputs.some(w=>!graph.layers.find(l=>l.name===name)!.off.includes(w.id))) &&
    graph.wires.filter(w=>w.a==="消耗破防" && w.b==="破防").length===1,"one shared stack reset");
  check(!graph.blocks.some(b=>["破防消耗分接","猛击消耗","碎甲消耗"].includes(b.id)),"no legacy consumption branches");
}

const liftRoutes=lesson.wires.filter(w=>w.a==="击飞倒地分接");
check(liftRoutes.length===5 && liftRoutes.filter(w=>w.b==="累积失衡").length===1 && !liftRoutes.some(w=>w.b==="可叠破防"),"shared physical outputs");
check(lesson.wires.some(w=>w.a==="破防分段" && w.out==="区间3" && w.b==="破防后"),"local stack check");
for(const actor of [5,6])for(const stacks of [0,1,2,3,4]){
  const test=new Engine(lesson);
  test.dictionary("破防").set(9,stacks);
  test.fire(test.inputs(actor)[0].id,actor);
  check(test.dictionary("破防").get(9)===Math.min(4,stacks+1),"stack boundary "+stacks);
  check((test.remaining(actor===5?"击飞":"倒地",9)>0)===(stacks>0),"repeat control "+stacks);
}
check(!lesson.blocks.some(b=>["触发击飞","触发倒地"].includes(b.id)),"no redundant physical junctions");
const emptyGraph={...demo(),layers:[] as Graph["layers"],units:[] as Graph["units"]};
const emptyWorld=new Engine(emptyGraph);
check(emptyWorld.dictionary("hp").size===0,"empty template library keeps global state");
emptyGraph.layers.push({name:"new",values:{hp:321},off:[]});
emptyWorld.addUnit({id:1,layer:"new",position:0,team:1});
check(emptyWorld.dictionary("hp").get(1)===321,"first instance after rebuilding the library");

const conflicting=physicalExample();
const liftInput=conflicting.wires.find(w=>w.b==="击飞倒地分接")!;
liftInput.end="right";
let rejectedDirection=false;
try{validate(conflicting);}catch(err){rejectedDirection=String(err).includes("同时输入和输出");}
check(rejectedDirection,"reject a mixed corner in the graph model");
check(migrateCorners(conflicting) && !migrateCorners(conflicting),"repair legacy corners once");
validate(conflicting);
const fractional=physicalExample();
const segment=fractional.blocks.find(b=>b.k==="range")!;
segment.limits=[-2,0.5,3.25];
for(const [v,i] of [[-3,0],[-2,1],[0.49,1],[0.5,2],[3.249,2],[3.25,3]]){
  const sim=new Engine(fractional);
  sim.dictionary("破防").set(9,v);
  sim.fire("输入击飞",5);
  const sent=new Set(fractional.wires.filter(w=>w.a===segment.id && sim.passages.some(p=>p.wire===w.id)).map(w=>w.out));
  check(i===0?sent.size===0:sent.size===1 && sent.has("区间"+i),"fractional dispatch "+v);
}
console.log("Directional junction and range checks passed");

// The freeze gate has reciprocal links on different ports and two neighboring outputs sharing one input.
const closePorts={sourceX:6,sourceY:0,targetX:74,targetY:8,sourcePosition:"right",targetPosition:"left"} as Parameters<typeof route>[0];
const reciprocal=separate([{id:"read",source:"ice",target:"gate",sourceHandle:"active",targetHandle:"condition"},
  {id:"clear",source:"gate",target:"ice",sourceHandle:"yes",targetHandle:"clear"}],[]);
const shortPath=route(closePorts,reciprocal[0].data.lanes);
check(shortPath.path.includes(" C") && shortPath.y>0 && shortPath.y<8,"near ports avoid gratuitous offset");
check(!/[CQ]/.test(route({...closePorts,targetY:0}).path),"aligned sockets use a straight segment");
const converging=separate(["yes","no"].map(id=>({id,source:"gate",sourceHandle:id,target:"merge",targetHandle:"top"})),
  [{id:"gate",position:{x:0,y:0},data:{}}],()=>({source:[{id:"yes",x:2,y:20,width:12,height:12},{id:"no",x:18,y:20,width:12,height:12}]}));
check(converging[0].data.lanes!.to!.across<0 && converging[1].data.lanes!.to!.across>0,"incoming lanes follow socket order rather than ID");

// Reproduce the freeze gate's bottom-to-left return at several vertical offsets.
for(const y of [10,40,72,100]){
  const back=route({sourceX:166,sourceY:y+6,targetX:-6,targetY:40,
    sourcePosition:"bottom",targetPosition:"left"} as Parameters<typeof route>[0],
    {targetBox:{id:"freeze",l:-7,r:87,t:-7,b:87}});
  const coords=back.path.match(/-?[0-9.]+/g)!.map(Number);
  const xs=coords.filter((_,i)=>i%2===0),ys=coords.filter((_,i)=>i%2===1);
  const left=xs.indexOf(Math.min(...xs)),bottom=ys.indexOf(Math.max(...ys));
  check(xs.every((v,i)=>!i || (i<=left?v<=xs[i-1]+1e-6:v>=xs[i-1]-1e-6)) &&
    ys.every((v,i)=>!i || (i<=bottom?v>=ys[i-1]-1e-6:v<=ys[i-1]+1e-6)),"no extra turns on freeze return");
}

// Four vertically stacked attacks feed the same left-facing socket.
const heights=[0,80,160,240];
const stacked=heights.map(y=>({id:String(y),position:{x:0,y},data:{},width:36,height:36}));
stacked.push({id:"sink",position:{x:144,y:236},data:{},width:26,height:22});
const incomingEdges=heights.map(y=>({id:String(y),source:String(y),target:"sink",sourceHandle:"out",targetHandle:"in"}));
const bundled=separate(incomingEdges,stacked,id=>id==="sink"?
  {target:[{id:"in",x:-6,y:5,width:12,height:12,position:"left"}]}:
  {source:[{id:"out",x:12,y:30,width:12,height:12,position:"bottom"}]});
for(const [i,edge] of bundled.entries()){
  const r=route({sourceX:18,sourceY:heights[i]+42,targetX:138,targetY:247,
    sourcePosition:"bottom",targetPosition:"left"} as Parameters<typeof route>[0],edge.data.lanes);
  check(edge.data.lanes?.occupied?.length===i,"shared input knows its neighboring routes");
  check(r.points.every((p,j)=>!j || p.x>=r.points[j-1].x-0.01),"no horizontal reversal in attack bundle");
  check(!r.points.some(p=>heights.some(y=>p.x<40 && p.y>y && p.y<y+36)),"avoid intervening attack buttons");
}
console.log("Shared input routing checks passed");

// A long diagonal entering the narrow gap between a gate and a register must not double back.
for(const edge of [68,74,82,90]){
  const wire=route({sourceX:325,sourceY:62,targetX:122,targetY:457,
    sourcePosition:"bottom",targetPosition:"left"} as Parameters<typeof route>[0],{
    targetBox:{id:"register",l:121,r:161,t:446,b:482},
    obstacles:[{id:"gate",l:-7,r:edge,t:444,b:490}]});
  const samples=wire.points;
  check(samples.every(p=>p.y<444 || p.x>edge),"stay clear of neighboring gate");
  for(let i=2;i<samples.length;i++){
    const [a,b,c]=samples.slice(i-2,i+1);
    const angle=Math.atan2(c.y-b.y,c.x-b.x)-Math.atan2(b.y-a.y,b.x-a.x);
    check(Math.cos(angle)>.8,"smooth register approach");
  }
}

// Bindings use weak event keys and are visible only down their own continuation.
const bindings=new Engine(demo());
const parentEvent=bindings.fire("cast",2);
bindings.step(6);
const targets=bindings.log.filter(row=>row.node==="key").map(row=>row.c);
check(targets.length===2 && targets[0].eventKey!==targets[1].eventKey,"one key per target");
check(!("indices" in parentEvent) && bindings.snapshot("key",parentEvent)===undefined,"no ancestor leak");
for(const child of targets){
  check(bindings.snapshots.get("key")!.get(child.eventKey)===child.current,"stored by event key");
  check(!!child.parent && bindings.snapshot("key",child.parent)===undefined,"binding isolated from siblings");
  check(bindings.read("key",{...child,current:2})===child.target,"binding survives context change");
  bindings.run(bindings.block("key"),"执行",{...child,current:1});
  const rebound=bindings.log.find(row=>row.node==="key")!.c;
  check(bindings.read("key",rebound)===1 && bindings.read("key",child)===child.target,"nearest binding wins");
  check(bindings.snapshot("r",rebound)===80,"ancestor register visible after rebinding");
}
bindings.step(90);
check([3,4].every(id=>bindings.dictionary("hp").get(id)===405),"delayed hits retain separate bindings");
const oldCast=demo();
oldCast.blocks.push({id:"origin",k:"tap",label:"施法 ID",x:0,y:0,n:0});
for(const w of oldCast.wires)if(w.b==="r" && w.port==="写入"){w.b="origin";w.port="执行";}
oldCast.wires.push({id:"w4",a:"origin",out:"索引",b:"atk",port:"索引"},{id:"w5",a:"origin",out:"继续",b:"r",port:"写入"});
check(upgradeCastSnapshot(oldCast) && !upgradeCastSnapshot(oldCast),"legacy timeline upgrade once");
const restoredCast=new Engine(oldCast);
restoredCast.fire("cast",1);
restoredCast.step(6);
check(restoredCast.dictionary("hp").get(3)===440,"legacy cast snapshot survives timeline delay");
console.log("Index binding checks passed");

// Both orange sockets face right. A nearby modifier must not force a late hairpin.
for(const gap of [120,130,140,146,160]){
  for(const reverse of [false,true]){
    const start=reverse?[91,26]:[78,237],finish=reverse?[78,237]:[91,26];
    const wire=route({sourceX:start[0]+6,sourceY:start[1],targetX:finish[0]+6,targetY:finish[1],
      sourcePosition:"right",targetPosition:"right"} as Parameters<typeof route>[0],{
      obstacles:[{id:"plus",l:gap,r:202,t:51,b:106},{id:"relay",l:19,r:66,t:144,b:190}]});
    const pts=wire.points;
    check(pts.every(p=>p.x<gap || p.y<51 || p.y>106),"clear modifier");
    check(pts.every((p,i)=>i===0 || (p.y-pts[i-1].y)*(finish[1]-start[1])>=0),"no vertical reversal");
    check(pts[1].x>pts[0].x && pts.at(-2)!.x>pts.at(-1)!.x,"outward and inward tangents");
    let turns=0;
    for(let i=2;i<pts.length;i++){
      if((pts[i].x-pts[i-1].x)*(pts[i-1].x-pts[i-2].x)<0)turns++;
    }
    check(turns===1,"one smooth lateral turn");
  }
}
console.log("Same-side socket routing checks passed");
