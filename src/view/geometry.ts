export const HIT_SIZE = 12;
export type Side = "left" | "right" | "top" | "bottom";
export type Outline = { width: number; height: number; radius: number; outset: number; scaleInset?: number };

/** Project an along-edge coordinate onto the outer edge, including the outer half of SVG strokes. */
export function boundary(box: Outline, side: Side, offset: number) {
  const vertical = side === "left" || side === "right";
  const length = vertical ? box.height : box.width;
  const depth = vertical ? box.width : box.height;
  const r = Math.min(box.radius, length / 2, depth / 2);
  const outer = r + box.outset;
  const along = Math.max(0, Math.min(length, offset));
  const delta = Math.max(0, r - along, along - length + r);
  const inset = r - Math.sqrt(Math.max(0, outer * outer - delta * delta));
  const cross = side === "left" || side === "top" ? inset : depth - inset;
  return vertical ? { x: cross, y: along } : { x: along, y: cross };
}

/** Use the same dimensions for HTML outlines and socket placement. */
export function specialOutline(kind: string, count=3): Outline {
  if (kind==="range")return {width:52,height:Math.max(40,20+count*16),radius:6,outset:0,scaleInset:10};
  if (kind==="relay") return {width:24,height:24,radius:0,outset:0};
  if (["sample", "relay", "tap", "register"].includes(kind))
    return { width: 26, height: 22, radius: 8, outset: 0 };
  if (kind === "timer" || kind === "signal")
    return { width: 80, height: 80, radius: 25, outset: 0 };
  return { width: 48, height: 36, radius: kind === "space" ? 16 : 10, outset: 0 };
}

/** Space sockets evenly along a side before projecting onto its rounded corners. */
export function sideSocket(box: Outline, side: "right" | "left", index: number, count: number, joint = false) {
  const fraction = joint ? (index + 0.5) / count : (index + 1) / (count + 1);
  return boundary(box, side, scaleY(box, fraction));
}

/** Align ticks, visible sockets and hit targets within the same padded scale. */
export function scaleY(box:Outline,fraction:number){
  const inset=box.scaleInset??0;
  return inset+(box.height-2*inset)*fraction;
}
