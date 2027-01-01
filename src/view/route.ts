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
type Lanes = { occupied?:Point[][]; from?: Fan; to?: Fan; offset?: number; obstacles?: Box[]; sourceBox?:Box; targetBox?:Box };
type Bounds = Partial<Record<"source"|"target", (Point & {id?:string|null;width:number;height:number;position?:keyof typeof dirs})[]|null>>;
type Ports=Pick<EdgeProps,"sourceX"|"sourceY"|"targetX"|"targetY"|"sourcePosition"|"targetPosition">;
let bundleCache:{signature:string;reserved:Map<string,Point[][]>}|undefined;
/** Use socket centers rather than node origins to keep converging lines in visual order. */
export function separate(edges: Edge[], nodes: Node[], bounds?:(id:string)=>Bounds|null|undefined) {
  const positions = new Map(nodes.map(n=>[n.id,n.position]));
  /** Junctions expose a source handle even when used as the receiving end. */
  function endpoint(edge:Edge,side:"source"|"target"){
    const id=edge[side], p=positions.get(id);
    if(!p)return;
    const name=edge[side==="source"?"sourceHandle":"targetHandle"];
    const handles=bounds?.(id);
    const h=handles?.[side]?.find(x=>x.id===name) ?? handles?.source?.find(x=>x.id===name);
    return h?{x:p.x+h.x+h.width/2,y:p.y+h.y+h.height/2,side:h.position}:{...p,side:undefined};
  }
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
          const p = endpoint(a,other), q = endpoint(b,other);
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
    const key = JSON.stringify([[edge.source,edge.sourceHandle],[edge.target,edge.targetHandle]].sort());
    const list = pairs.get(key) ?? [];
    list.push(edge);
    pairs.set(key, list);
  }
  const obstacles = nodes.map(({id, position, measured, width, height}) => ({
    id, l: position.x - 7, t: position.y - 7,
    r: position.x + (measured?.width ?? width ?? 48) + 7,
    b: position.y + (measured?.height ?? height ?? 48) + 7,
  }));
  const byId=new Map(obstacles.map(box=>[box.id,box]));
  for (const list of pairs.values()) {
    list.forEach((edge, i) => {
      const lane = lanes.get(edge.id) ?? {};
      lane.offset = (i - (list.length - 1) / 2) * 36 * (edge.source < edge.target ? 1 : -1);
      lane.sourceBox=byId.get(edge.source);
      lane.targetBox=byId.get(edge.target);
      lane.obstacles = obstacles.filter(box => box.id !== edge.source && box.id !== edge.target);
      lanes.set(edge.id, lane);
    });
  }
  // Plan shared bundles in stable order and reserve each earlier path for its siblings.
  const groups=new Map<string,Edge[]>();
  for(const edge of edges){
    const lane=lanes.get(edge.id)!;
    if(!lane.to && !lane.from)continue;
    const key=JSON.stringify(lane.to?["in",edge.target,edge.targetHandle]:["out",edge.source,edge.sourceHandle]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(edge);
  }
  const layouts=Array.from(groups.values()).map(group=>group.map(edge=>({
    edge,a:endpoint(edge,"source"),b:endpoint(edge,"target")
  })));
  const signature=JSON.stringify([obstacles,layouts.map(group=>group.map(({edge,a,b})=>[edge.id,a,b]))]);
  let reserved=bundleCache?.signature===signature?bundleCache.reserved:undefined;
  if(!reserved){
    reserved=new Map();
    for(const group of layouts){
      const paths:Point[][]=[];
      for(const {edge,a,b} of group){
        if(!a?.side || !b?.side)continue;
        const source=move(a,dirs[a.side],HIT_SIZE/2),target=move(b,dirs[b.side],HIT_SIZE/2);
        const input={sourceX:source.x,sourceY:source.y,targetX:target.x,targetY:target.y,
          sourcePosition:a.side,targetPosition:b.side} as Ports;
        const lane=lanes.get(edge.id)!;
        reserved.set(edge.id,paths.slice());
        paths.push(route(input,{...lane,occupied:paths}).points);
      }
    }
    bundleCache={signature,reserved};
  }
  for(const [id,paths] of reserved)lanes.get(id)!.occupied=paths;
  return edges.map((e) => ({
    ...e,
    data: { ...e.data, lanes: lanes.get(e.id) },
  }));
}
/** Spread tangents across a limited cone so arrowheads converge only at the socket. */
function fan(d: Point, slot?: Fan, spread=1) {
  const angle = slot
    ? spread * (d.y ? slot.across : slot.rank) * Math.min(0.53, 1.85 / (slot.count - 1))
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

/** Euclidean distance in canvas coordinates. */
function distance(a:Point,b:Point){return Math.hypot(a.x-b.x,a.y-b.y);}

/** Unit direction, also defined for coincident handles. */
function unit(a:Point,b:Point){
  const d=distance(a,b)||1;
  return {x:(b.x-a.x)/d,y:(b.y-a.y)/d};
}

/** Alignment of two directions. */
function dot(a:Point,b:Point){return a.x*b.x+a.y*b.y;}

/** Penalize parallel travel near another path more than a brief crossing. */
function crowd(a:Point,b:Point,occupied:Point[][]){
  if(!occupied.length)return 0;
  const d=unit(a,b),len=distance(a,b);
  let cost=0;
  for(const line of occupied)for(let i=1;i<line.length;i++){
    const p=line[i-1],q=line[i];
    const u=(p.x-a.x)*d.x+(p.y-a.y)*d.y,v=(q.x-a.x)*d.x+(q.y-a.y)*d.y;
    const overlap=Math.min(len,Math.max(u,v))-Math.max(0,Math.min(u,v));
    if(overlap<=0)continue;
    const gap=Math.abs((p.x+q.x-2*a.x)*d.y-(p.y+q.y-2*a.y)*d.x)/2;
    if(gap<10)cost+=overlap*(1-gap/10)*1.6;
  }
  return cost;
}

/** Search visible corners with a Euclidean lower bound. Only expand obstacles hit by a proposed shortcut. */
function search(a:Point,b:Point,from:Point,to:Point,boxes:Box[],occupied:Point[][]){
  const points=[a,b],known=new Set<Box>();
  // The arrival heading changes the next turn cost. Retain the best state per angular sector.
  type State={index:number;cost:number;estimate:number;dir:Point;parent?:State};
  const open:State[]=[{index:0,cost:0,estimate:distance(a,b),dir:from}];
  const visited=new Map<number,number>();
  /** Add clearance samples around the blocking rectangle, avoiding buried corners. */
  function expand(box:Box){
    if(known.has(box))return;
    known.add(box);
    for(const x of [box.l-3,box.r+3])for(const y of [box.t-3,box.b+3]){
      const p={x,y};
      if(boxes.some(o=>intersects(p,p,o)))continue;
      points.push(p);
    }
  }
  for(const box of boxes)if(intersects(a,b,box))expand(box);
  for(let step=0;step<180 && open.length;step++){
    let best=0;
    for(let i=1;i<open.length;i++)if(open[i].estimate<open[best].estimate)best=i;
    const current=open[best];
    open[best]=open[open.length-1];
    open.pop();
    if(current.index===1){
      const path:Point[]=[];
      for(let node:State|undefined=current;node;node=node.parent)path.push(points[node.index]);
      return path.reverse();
    }
    const p=points[current.index];
    for(let j=1;j<points.length;j++){
      if(j===current.index || j===current.parent?.index)continue;
      const q=points[j],dir=unit(p,q);
      const angle=1-dot(current.dir,dir),exit=j===1?1+dot(to,dir):0;
      const base=current.cost+distance(p,q)+18*(angle*angle+exit*exit);
      const sector=Math.round(Math.atan2(dir.y,dir.x)*4/Math.PI);
      const key=j*8+((sector+8)%8);
      if(base>=(visited.get(key)??Infinity))continue;
      const blocker=boxes.find(o=>intersects(p,q,o));
      if(blocker){expand(blocker);continue;}
      const cost=base+crowd(p,q,occupied);
      if(cost>=(visited.get(key)??Infinity))continue;
      visited.set(key,cost);
      open.push({index:j,cost,estimate:cost+distance(q,b),dir,parent:current});
    }
  }
  return [a,b];
}

type Curve={path:string;points:Point[]};
/** Fit smooth tangents to the chosen route. Shorten handles locally if the curve cuts a corner. */
function fit(knots:Point[],from:Point,to:Point,boxes:Box[],tension:number,exitTension=tension):Curve{
  const points=[knots[0]];
  let path="";
  const tangents=knots.map((p,i)=>{
    if(!i)return from;
    if(i===knots.length-1)return {x:-to.x,y:-to.y};
    const u=unit(knots[i-1],p),v=unit(p,knots[i+1]);
    const tangent=unit({x:0,y:0},{x:u.x+v.x,y:u.y+v.y});
    // A horizontal or vertical final approach must not acquire a second extremum.
    if(i===1 && dot(u,from)>.9999){
      if(!from.y)tangent.y=0;
      if(!from.x)tangent.x=0;
    }
    if(i===knots.length-2 && dot(v,to)<-.9999){
      if(!to.y)tangent.y=0;
      if(!to.x)tangent.x=0;
    }
    return tangent;
  });
  for(let i=1;i<knots.length;i++){
    const a=knots[i-1],b=knots[i],d=distance(a,b),dir=unit(a,b);
    const u=tangents[i-1],v=tangents[i];
    if(dot(u,dir)>.99999 && dot(v,dir)>.99999){
      path+=" L"+xy(b);points.push(b);continue;
    }
    let reach=Math.min(150,d*tension);
    for(let attempt=0;;attempt++){
      const c=move(a,u,reach),e=move(b,v,-Math.min(180,d*exitTension)*(.56**attempt));
      for(const axis of ["x","y"] as const){
        if((b[axis]-a[axis])*(e[axis]-c[axis])<0 && dot(u,dir)>=0 && dot(v,dir)>=0)
          {
          const fraction=(b[axis]-a[axis])/(c[axis]-a[axis]+b[axis]-e[axis]);
          Object.assign(c,move(a,u,distance(c,a)*fraction));
          Object.assign(e,move(b,v,-distance(e,b)*fraction));
        }
      }
      const samples:Point[]=[];
      let prev=a,blocked=false;
      const steps=Math.max(12,Math.min(64,Math.ceil(d/9)));
      for(let k=1;k<=steps;k++){
        const t=k/steps,r=1-t;
        const p={x:r*r*r*a.x+3*r*t*(r*c.x+t*e.x)+t*t*t*b.x,
          y:r*r*r*a.y+3*r*t*(r*c.y+t*e.y)+t*t*t*b.y};
        if(attempt<5 && boxes.some(box=>intersects(prev,p,box))){blocked=true;break;}
        samples.push(p);prev=p;
      }
      if(blocked){reach*=.56;continue;}
      path+=" C"+xy(c)+" "+xy(e)+" "+xy(b);
      points.push(...samples);
      break;
    }
  }
  return {path,points};
}

/** Evaluate the actual smoothed path, including length, curvature and occupied space. */
function energy(curve:Curve,boxes:Box[],occupied:Point[][],from:Point,to:Point){
  let sum=0,prev=from,priorLength=0;
  for(let i=1;i<curve.points.length;i++){
    const a=curve.points[i-1],b=curve.points[i],dir=unit(a,b);
    if(boxes.some(box=>intersects(a,b,box)))sum+=10000;
    const length=distance(a,b);
    if(length<1e-6)continue;
    sum+=length+crowd(a,b,occupied);
    // Penalize sharp turns per unit of arc length, especially near an arrow.
    sum+=1200*Math.max(0,1-dot(prev,dir))/Math.max(1,length+priorLength);
    priorLength=length;
    prev=dir;
  }
  return sum+1200*Math.max(0,1+dot(prev,to))/Math.max(1,priorLength);
}

/** Extract the point halfway along the rendered wire, regardless of segment count. */
function halfway(points:Point[]){
  let rest=points.reduce((sum,p,i)=>i?sum+distance(points[i-1],p):0,0)/2;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=distance(a,b);
    if(rest<=len)return move(a,unit(a,b),rest);
    rest-=len;
  }
  return points[0];
}
/** Route from socket centers; keep the terminal tangent and arrow on the same axis. */
export function route(
  p: Ports,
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
  const directFacing=facing===-1 && forward>0 && !lanes.offset;
  // Near-parallel branches need only a few degrees to meet a shared port.
  const spread=directFacing?Math.min(1,Math.atan2(cross,forward)*3):1;
  const departure=fan(s,lanes.from,spread),arrival=fan(t,lanes.to,spread);
  const end=move(b,arrival,Math.min(15,dist*.45+4,directFacing?forward*.35:15));
  const occupied=lanes.occupied??[];
  const boxes=(lanes.obstacles??[]).filter(o=>o.r>=Math.min(a.x,b.x)-130 && o.l<=Math.max(a.x,b.x)+130 &&
    o.b>=Math.min(a.y,b.y)-130 && o.t<=Math.max(a.y,b.y)+130);
  const obstacles=[...boxes];
  // Protect the back of each socket, including isolated wires without node measurements.
  for(const [p,n,box] of [[a,s,lanes.sourceBox],[b,t,lanes.targetBox]] as const){
    const body=box??{id:"",l:p.x-24,r:p.x+24,t:p.y-24,b:p.y+24};
    const inner={...body};
    if(n.x>0)inner.r=p.x-1;
    if(n.x<0)inner.l=p.x+1;
    if(n.y>0)inner.b=p.y-1;
    if(n.y<0)inner.t=p.y+1;
    obstacles.push(inner);
  }
  const offset=lanes.offset??0;
  const dir=unit(a,end);
  // Compare unforced curves first. No intermediate point is tied to a socket row.
  const straight=[a,end];
  let best=fit(straight,departure,arrival,[],.36);
  let score=energy(best,obstacles,occupied,departure,arrival);
  /** Compare all candidates in signal order, including ones discovered in reverse. */
  function consider(option:Curve){
    const value=energy(option,obstacles,occupied,departure,arrival);
    if(value<score){score=value;best=option;}
  }
  const difficult=forward<=0 || approach<=0 || score>dist*1.15+12;
  if(difficult){
    const tensions=[.14,.23,.36,.52,.75];
    for(const enter of tensions)for(const exit of tensions){
      if(enter===.36 && exit===.36)continue;
      consider(fit(straight,departure,arrival,[],enter,exit));
    }
  }
  if(score>=10000 || (difficult && score>dist*1.1+12)){
    const length=Math.min(14,dist*.2);
    const lead=move(a,departure,length),tail=move(end,arrival,length);
    const outward=search(lead,tail,departure,arrival,obstacles,occupied);
    const inward=search(tail,lead,arrival,departure,obstacles,occupied).reverse();
    const identical=outward.length===inward.length && outward.every((p,i)=>distance(p,inward[i])<.01);
    for(const guide of identical?[outward]:[outward,inward]){
      const knots=[a,...guide.slice(1,-1),end];
      if(knots.length<3)continue;
      for(const tension of [.2,.36,.5])consider(fit(knots,departure,arrival,obstacles,tension));
    }
  }
  // Keep exact duplicates visually distinct without bending unrelated lines.
  if(offset){
    const v={x:-dir.y,y:dir.x};
    const option=fit([a,move(move(a,dir,dist*.25),v,offset),move(move(end,dir,-dist*.25),v,offset),end],departure,arrival,obstacles,.34);
    if(energy(option,obstacles,occupied,departure,arrival)<score+500)best=option;
  }
  const path="M"+xy(a)+best.path;
  const {x,y}=halfway(best.points);
  const tip = move(b, arrival, directFacing?Math.min(2,forward*0.1):2),
    base = move(b, arrival, Math.min(12, dist * 0.45 + 4, directFacing?forward*0.35:12)),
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
    points:best.points,
    stem: "M" + xy(end) + " L" + xy(tip),
    path: path + " L" + xy(tip),
    tip,
    arrow,
    x,
    y,
  };
}
