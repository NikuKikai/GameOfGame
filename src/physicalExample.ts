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
  if(g.bundled)return simplifyLift(g);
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
