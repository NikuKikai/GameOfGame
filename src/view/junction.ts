import {blockPorts, type Graph, type Block, type Wire} from "../model";
import type { Connection } from "@xyflow/react";
import type { Side } from "./geometry";

export const corners:Side[]=["left","right","top","bottom"];

/** Transparent junctions have interchangeable physical sockets. */
export function junction(b:Block){
  return b.k==="relay";
}

/** Freeze the last visible sockets when opening a document without explicit corners. */
export function migrateCorners(g:Graph){
  if(!g?.blocks || !g.wires)return false;
  const blocks=new Map(g.blocks.map(b=>[b.id,b]));
  let changed=false;
  /** Reproduce the legacy layout once, before any editor movement. */
  function previous(b:Block,other:Block):Side {
    changed=true;
    const dx=other.x-b.x,dy=other.y-b.y;
    return Math.abs(dx)>=Math.abs(dy)?dx<0?"left":"right":dy<0?"top":"bottom";
  }
  for(const w of g.wires){
    const a=blocks.get(w.a)!,b=blocks.get(w.b)!;
    if(!a || !b)continue;
    if(junction(a))w.start??=previous(a,b);
    if(junction(b))w.end??=previous(b,a);
  }
  // Older layouts could place both directions on a single corner.
  for(const b of g.blocks.filter(junction)){
    const incoming=g.wires.filter(w=>w.b===b.id);
    const outgoing=g.wires.filter(w=>w.a===b.id);
    const used=new Set(outgoing.map(w=>w.start));
    if(!incoming.some(w=>used.has(w.end)))continue;
    const side=corners.find(c=>!used.has(c) && !incoming.some(w=>w.end===c)) ??
      corners.find(c=>!used.has(c)) ?? "top";
    for(const w of outgoing)if(w.start===side)w.start="right";
    for(const w of incoming)if(used.has(w.end))w.end=side;
    changed=true;
  }
  return changed;
}

/** Resolve physical endpoints into the original typed input and output names. */
export function resolveLink(c:Connection,lookup:(id:string)=>Block):Omit<Wire,"id">|null {
  let a=lookup(c.source), b=lookup(c.target);
  let from=c.sourceHandle??"",to=c.targetHandle??"";
  if(a.id===b.id && junction(a))return null;
  // A drag starting at a junction may finish on an ordinary output.
  if(junction(a) && !junction(b) && !to.startsWith("in:")){
    [a,b]=[b,a]; [from,to]=[to,from];
  }
  if((!junction(a) && from.startsWith("in:")) || (!junction(b) && !to.startsWith("in:")))return null;
  const start=junction(a)?corners.find(side=>side===from):undefined;
  const end=junction(b)?corners.find(side=>side===to):undefined;
  if((junction(a)&&!start)||(junction(b)&&!end))return null;
  return {a:a.id,b:b.id,out:start?blockPorts(a)[1][0]:from,port:end?blockPorts(b)[0][0]:to.slice(3),
    ...(start?{start}:{}),...(end?{end}:{})};
}

/** Move either junction corner in place so dispatch order and layer permissions survive. */
export function reconnectJunction(g:Graph,link:Omit<Wire,"id">){
  if((!link.start && !link.end) || !acceptsLink(g.wires,link))return false;
  const existing=g.wires.find(w=>w.a===link.a && w.b===link.b &&
    w.out===link.out && (link.start!==undefined || w.port===link.port));
  if(!existing)return false;
  if(link.start)existing.start=link.start;
  if(link.end)existing.end=link.end;
  existing.port=link.port;
  return true;
}

/** Direction is structural, independent of template permissions. */
export function cornerRole(wires:Wire[],id:string,side:Side){
  if(wires.some(w=>w.a===id && w.start===side))return "output";
  if(wires.some(w=>w.b===id && w.end===side))return "input";
  return "free";
}

/** Check both ends before creating or relocating a connection. */
export function acceptsLink(wires:Wire[],link:Omit<Wire,"id">|null){
  return !!link && (!link.start || cornerRole(wires,link.a,link.start)!=="input") &&
    (!link.end || cornerRole(wires,link.b,link.end)!=="output");
}
