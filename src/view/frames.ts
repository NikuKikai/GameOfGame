import type { Block, FrameSpace, Graph } from "../model";
import { specialOutline } from "./geometry";

type Rect = NonNullable<FrameSpace["rect"]>;
export type Region = FrameSpace & {rect:Rect};
type Item = {id:string;position:{x:number;y:number};measured?:{width?:number;height?:number};data:{b:Block}};

/** Estimate unmeasured drops using the same body dimensions as the canvas. */
export function body(b:Block, size?:Item["measured"]):Rect {
  const fallback = ["state","reference"].includes(b.k) ? [60,32] :
    b.k === "constant" ? [44,32] : b.k === "timeline" ? [((b.beats?.length ?? 0)+6)*16,48] :
    ["input","effect","add","sub","mul","div","le","gate"].includes(b.k) ? [36,36] :
    [specialOutline(b.k,b.limits?.length).width,specialOutline(b.k,b.limits?.length).height];
  return {x:b.x,y:b.y,width:size?.width ?? fallback[0],height:size?.height ?? fallback[1]};
}

/** Convert old member-relative margins once, before any preview movement. */
export function regions(nodes:Item[], frames:FrameSpace[] = []):Region[] {
  const names = new Set([...frames.map(f=>f.name),...nodes.map(n=>n.data.b.group)]);
  const result:Region[]=[];
  for(const name of names){
    if(!name) continue;
    const f = frames.find(a=>a.name===name) ?? {name,left:10,right:10,top:10,bottom:10};
    if(f.rect){ result.push({...f,rect:f.rect}); continue; }
    const items=nodes.filter(n=>n.data.b.group===name).map(n=>body(n.data.b,n.measured));
    if(!items.length) continue;
    const x=Math.min(...items.map(b=>b.x))-12-f.left, y=Math.min(...items.map(b=>b.y))-12-f.top;
    const width=Math.max(...items.map(b=>b.x+b.width))+12+f.right-x;
    const height=Math.max(...items.map(b=>b.y+b.height))+12+f.bottom-y;
    result.push({...f,rect:{x,y,width,height}});
  }
  return result;
}

/** Boundary contact is legal; only positive intersection counts. */
function intersects(a:Rect,b:Rect){
  return a.x<b.x+b.width && b.x<a.x+a.width && a.y<b.y+b.height && b.y<a.y+a.height;
}

/** Check only the objects being moved so legacy intersections can be repaired. */
export function placement(frames:Region[],items:Map<string,Rect>, moving?:string){
  const invalid=new Set<string>(), hot=new Set<string>(), owners=new Map<string,string>();
  for(const f of frames){
    const r=f.rect;
    if(moving===f.name){
      hot.add(f.name);
      for(const other of frames) if(other!==f && intersects(r,other.rect)){
        invalid.add(f.name); invalid.add(other.name);
      }
    }
    for(const [id,b] of items){
      if(!intersects(r,b)) continue;
      if(moving && moving!==f.name) continue;
      hot.add(f.name);
      if(b.x<r.x || b.y<r.y || b.x+b.width>r.x+r.width || b.y+b.height>r.y+r.height || owners.has(id)){
        invalid.add(f.name); invalid.add(id);
      } else owners.set(id,f.name);
    }
  }
  return {invalid,hot,owners};
}

/** Commit coordinates and membership together, or keep the original document. */
export function place(g:Graph, frames:Region[], items:Map<string,Rect>, moving?:string){
  const {invalid,owners}=placement(frames,items,moving);
  if(invalid.size) return false;
  g.frames=frames;
  for(const n of g.blocks){
    const r=items.get(n.id);
    if(!r) continue;
    if(moving && !owners.has(n.id)) continue;
    n.x=r.x; n.y=r.y; n.group=owners.get(n.id);
  }
  return true;
}
