import { route, separate } from "./view/route";
import { demo, validate, type Graph } from "./model";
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
const mixed = new Engine(demo());
mixed.fire("cast", 1);
mixed.fire("cast", 2);
mixed.dictionary("atk").set(1, 75);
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
