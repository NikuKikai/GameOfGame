import saved from "./physicalDefault.json";
import {mergeConsumption} from "./endfield";
import {normalizeRelays,type Graph,type Wire} from "./model";

/** Build from the edited teaching document, keeping the original layout as a recoverable source. */
export function physicalExample():Graph {
  const g=structuredClone(saved) as Graph;
  compactRoutes(g);
  mergeConsumption(g);
  normalizeRelays(g);
  return g;
}

/** Bundle only stock routes. Keep each original branch and its independent permissions. */
export function compactRoutes(g:Graph) {
  if(!g.blocks.some(b=>b.id==="预置冻结")) return false;
  if(g.bundled){
    const simplified=simplifyLift(g);
    const clarified=clarifyStacks(g);
    return segmentStacks(g) || clarified || simplified;
  }
  g.bundled=true;
  /** Preserve the layer union on the shared trunk. */
  function trunk(w:Wire, branches:Wire[]){
    g.wires.push(w);
    for(const l of g.layers) for(const off of [l.off,l.receiveOff])
      if(off && branches.every(a=>off.includes(a.id))) off.push(w.id);
  }
  /** Locate existing example anchors even after a group has been renamed. */
  function get(id:string){return g.blocks.find(b=>b.id===id);}
  /** Route a single source through a junction before distributing to existing inputs. */
  function fan(id:string,x:number,y:number,links:Wire[],group?:string){
    if(!links.length || get(id)) return;
    const {a,out}=links[0];
    g.blocks.push({id,k:"relay",x,y,n:0,label:id,group});
    trunk({id:"in-"+id,a,out,b:id,port:out!=="值"?"执行":"值"},links);
    for(const w of links){w.a=id;w.out=out!=="值"?"继续":"值";}
  }
  const branches=g.wires.filter(w=>w.a==="首次破防" && w.out==="否" &&
    ["触发击飞","触发倒地","触发猛击","触发碎甲"].includes(w.b));
  const root=get("首次破防"),lift=get("触发击飞"),hit=get("触发猛击");
  if(root && lift && hit && branches.length===4){
    fan("破防后",root.x+16,Math.min(lift.y,hit.y)-176,branches);
    fan("击飞倒地分接",lift.x-48,lift.y+80,branches.filter(w=>["触发击飞","触发倒地"].includes(w.b)),lift.group);
    fan("猛击碎甲分接",hit.x-48,hit.y+80,branches.filter(w=>["触发猛击","触发碎甲"].includes(w.b)),hit.group);
  }
  const scale=get("猛击倍率");
  if(scale) fan("消耗倍率分接",scale.x-80,scale.y+48,
    g.wires.filter(w=>w.a==="消耗倍率" && ["猛击倍率","碎甲倍率","碎甲时长"].includes(w.b)),scale.group);
  /** Merge event lines without adding their numeric payloads together. */
  function merge(id:string,sources:string[],x:number,y:number,group?:string){
    const links=g.wires.filter(w=>sources.includes(w.a) && w.b==="信号" && w.out==="携值");
    if(links.length!==sources.length || get(id)) return;
    g.blocks.push({id,k:"relay",x,y,n:0,label:id,group});
    trunk({id:"out-"+id,a:id,out:"携值",b:"信号",port:"写入"},links);
    for(const w of links){w.b=id;w.port="执行";}
  }
  const a=get("击飞伤害"),b=get("猛击伤害");
  if(a && b){
    merge("击飞倒地伤害",["击飞伤害","倒地伤害"],a.x+80,a.y+64,a.group);
    merge("猛击碎甲伤害",["猛击伤害","碎甲伤害"],b.x+80,b.y+64,b.group);
    merge("异常伤害",["击飞倒地伤害","猛击碎甲伤害"],b.x-272,b.y-192);
  }
  simplifyLift(g);
  clarifyStacks(g);
  segmentStacks(g);
  return true;
}

/** Remove only disconnected legacy readers in the physical demo's stagger area. */
export function removeUnusedSignals(g:Graph){
  const unused=new Set(g.blocks.filter(b=>b.k==="signal" && b.group==="失衡" &&
    !g.wires.some(w=>w.a===b.id || w.b===b.id)).map(b=>b.id));
  if(!unused.size)return false;
  g.blocks=g.blocks.filter(b=>!unused.has(b.id));
  for(const l of g.layers) for(const id of unused) delete l.values[id];
  return true;
}

/** Fold stock lift and knockdown branches only when every layer can keep its permissions. */
function simplifyLift(g:Graph){
  const root="击飞倒地分接";
  const branches=["触发击飞","触发倒地"];
  const routes=branches.map(id=>g.wires.filter(w=>w.a===id || w.b===id));
  for(const [i,links] of routes.entries()){
    const id=branches[i], name=id.slice(2);
    if(g.blocks.find(b=>b.id===id)?.k!=="relay" || links.length!==5 ||
      !links.some(w=>w.a===root && w.b===id) ||
      ![name+"伤害",name,"可叠破防","累积失衡"].every(target=>links.some(w=>w.a===id && w.b===target)))return false;
  }
  // Preserve custom edits, including templates that intentionally dispatch both actions.
  for(const l of g.layers){
    for(const off of [l.off,l.receiveOff??[]]){
      if(routes.some(links=>links.some(w=>off.includes(w.id)!==off.includes(links[0].id))))return false;
    }
    if(routes.every(links=>!l.off.includes(links[0].id)))return false;
    for(const w of routes[0])if(["可叠破防","累积失衡"].includes(w.b) &&
      l.receiveOff?.includes(w.id)!==l.receiveOff?.includes(routes[1].find(a=>a.b===w.b)!.id))return false;
  }
  const removed=new Set(routes.flat().filter(w=>w.a===root).map(w=>w.id));
  for(const target of ["可叠破防","累积失衡"]){
    const [keep,drop]=routes.map(links=>links.find(w=>w.b===target)!);
    removed.add(drop.id);
    for(const l of g.layers)if(!l.off.includes(drop.id))l.off=l.off.filter(id=>id!==keep.id);
    keep.start=target==="可叠破防"?"top":"left";
  }
  for(const l of g.layers){
    l.off=l.off.filter(id=>!removed.has(id));
    if(l.receiveOff)l.receiveOff=l.receiveOff.filter(id=>!removed.has(id));
  }
  g.blocks=g.blocks.filter(b=>!branches.includes(b.id));
  g.wires=g.wires.filter(w=>!removed.has(w.id));
  const outputs=g.wires.filter(w=>branches.includes(w.a));
  // Dispatch damage before stacking, then start the timer before adding stagger.
  const order=["击飞伤害","倒地伤害","可叠破防","击飞","倒地","累积失衡"];
  outputs.sort((a,b)=>order.indexOf(a.b)-order.indexOf(b.b));
  let i=0;
  g.wires=g.wires.map(w=>branches.includes(w.a)?{...outputs[i++],a:root}:w);
  return true;
}

/** Shorten only the original physical-demo route, keeping edited branch restrictions intact. */
function clarifyStacks(g:Graph){
  const nodes=new Map(g.blocks.map(b=>[b.id,b]));
  const zero=nodes.get("尚未破防"), cap=nodes.get("破防上限");
  const first=nodes.get("首次破防"), repeat=nodes.get("可叠破防");
  const route=g.wires.find(w=>w.id==="ef166" && w.a==="击飞倒地分接" && w.b==="可叠破防");
  const path=["in-破防后","in-击飞倒地分接"].map(id=>g.wires.find(w=>w.id===id));
  if(!route || !first || !repeat || zero?.fixed!==0 || cap?.fixed!==3 ||
    zero.comparison || cap.comparison || path[0]?.a!==first.id || path[0].out!=="否" ||
    path[0].b!=="破防后" || path[1]?.a!=="破防后" || path[1].b!==route.a ||
    g.wires.some(w=>[route.a,"破防后"].includes(w.b) && !path.includes(w)))return false;
  for(const l of g.layers)for(const off of [l.off,l.receiveOff]){
    if(off && !off.includes(route.id) && path.some(w=>off.includes(w!.id)))off.push(route.id);
  }
  route.a=first.id;
  route.out="否";
  delete route.start;
  zero.comparison="eq";
  cap.comparison="lt";
  cap.fixed=4;
  if(cap.label==="破防上限")cap.label="未满层";
  if(first.x===896 && first.y===448 && repeat.x===768 && repeat.y===448 &&
     zero.x===624 && zero.y===384 && cap.x===624 && cap.y===448){
    Object.assign(first,{x:720,y:368});
    Object.assign(repeat,{x:880,y:448});
    Object.assign(cap,{x:656,y:464});
  }
  return true;
}

/** Replace the stock integer comparisons with one interval dispatcher, preserving both permission masks. */
function segmentStacks(g:Graph){
  const find=(id:string)=>g.blocks.find(b=>b.id===id);
  const zero=find("尚未破防"),cap=find("破防上限"),first=find("首次破防");
  const id="破防分段";
  if(find(id) || first?.k!=="gate" || find("可叠破防")?.k!=="gate" ||
    zero?.comparison!=="eq" || zero.fixed!==0 || cap?.comparison!=="lt" || cap.fixed!==4)return false;
  const old=[first.id,zero.id,cap.id,"可叠破防"];
  const links=g.wires.filter(w=>old.includes(w.a)||old.includes(w.b));
  const edge=(a:string,b:string,out:string,port="执行")=>links.find(w=>w.a===a && w.b===b && w.out===out && w.port===port);
  const read=edge("破防快照",zero.id,"值","左"),start=edge("破防快照",first.id,"完成");
  const initial=links.find(w=>w.a===first.id && w.out==="是");
  const repeat=edge(first.id,"破防后","否"),check=edge(first.id,"可叠破防","否");
  const add=initial && edge("可叠破防",initial.b,"是");
  const full="full-破防后";
  if(links.length!==9 || !read || !start || !initial || !repeat || !check || !add ||
    !edge(zero.id,first.id,"值","条件") || !edge("破防快照",cap.id,"值","左") ||
    !edge(cap.id,"可叠破防","值","条件") || g.wires.some(w=>w.id===full))return false;
  const removed=new Set(links.filter(w=>![read,start,initial,repeat,add].includes(w)).map(w=>w.id));
  for(const layer of g.layers){
    for(const off of [layer.off,layer.receiveOff]){
      if(!off)continue;
      if(off.includes(repeat.id))off.push(full);
      if(off.includes(check.id) && !off.includes(add.id))off.push(add.id);
    }
    layer.off=layer.off.filter(v=>!removed.has(v));
    if(layer.receiveOff)layer.receiveOff=layer.receiveOff.filter(v=>!removed.has(v));
  }
  g.blocks=g.blocks.filter(b=>!old.includes(b.id) || b===first);
  Object.assign(first,{k:"range",id,label:id,limits:[0,1,4]});
  g.wires=g.wires.filter(w=>!removed.has(w.id));
  start.b=read.b=id;
  read.port="值";
  initial.a=repeat.a=add.a=id;
  initial.out="区间1";
  repeat.out=add.out="区间2";
  g.wires.push({...repeat,id:full,out:"区间3"});
  return true;
}
