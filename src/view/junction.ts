import {blockPorts, type Block, type Wire} from "../model";
import type { Connection } from "@xyflow/react";
import type { Side } from "./geometry";

export const corners:Side[]=["left","right","top","bottom"];

/** Transparent junctions have interchangeable physical sockets. */
export function junction(b:Block){
  return b.k==="relay";
}

/** Old documents have only logical ports. Face the other node until a corner is explicitly chosen. */
export function corner(b:Block,other:Block,side?:Side):Side {
  if(side && corners.includes(side)) return side;
  const dx=other.x-b.x,dy=other.y-b.y;
  return Math.abs(dx)>=Math.abs(dy)?dx<0?"left":"right":dy<0?"top":"bottom";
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
