import { boundary, HIT_SIZE, type Outline, type Side } from "./geometry";
import { useContext } from "react";
import { Handle, PortFocus } from "./Socket";
import { Position } from "@xyflow/react";
import type { FormalNodeData, NodePort, PortKind } from "./types";

export const GRID = 16;

export const PORT_RADIUS = 3.25;
export const MINI_SIZE = 36;
export const STATE_WIDTH = 60;
export const NODE_HEIGHT = GRID * 3;

export type Layout = Outline;

export type PortSide = Side;
export type PortAlign = "start" | "center";

export type PositionedPort = {
  handlePosition: Position;
  port: NodePort;
  x: number;
  y: number;
};

/** portId for the shared graph view. */

export function portId(port: NodePort) {
  return port.id;
}

/** nodeLayout for the shared graph view. */

export function nodeLayout(data: FormalNodeData): Layout {
  if (data.kind === "scope") {
    return {
      radius: 0, outset: 0,
      width: Number(
        data.params.find((param) => param.id === "width")?.value ?? 320,
      ),
      height: Number(
        data.params.find((param) => param.id === "height")?.value ?? 224,
      ),
    };
  }

  if (data.kind === "state" || data.kind === "register") {
    return { width: STATE_WIDTH, height: 32, radius: 16, outset: data.kind === "state" ? 0 : 1 };
  }
  if (data.kind === "trigger" && data.triggerType === "timeline") {
    return {
      width: Math.max(3, (data.timelinePorts?.length ?? 1) + 2) * GRID,
      height: NODE_HEIGHT, radius: 10, outset: 1,
    };
  }

  if (data.kind === "constant") return { width: 44, height: 32, radius: 16, outset: 1 };
  return { width: MINI_SIZE, height: MINI_SIZE, radius: data.operatorType ? MINI_SIZE / 2 : 10, outset: data.operatorType ? 0 : 1 };
}

/** centeredHandle for the shared graph view. */

export function centeredHandle(x: number, y: number) {
  return {
    width: HIT_SIZE, height: HIT_SIZE, right: "auto", bottom: "auto",
    left: x - HIT_SIZE / 2,
    top: y - HIT_SIZE / 2,
  };
}

/** portSideToHandlePosition for the shared graph view. */

function portSideToHandlePosition(side: PortSide) {
  if (side === "top") {
    return Position.Top;
  }
  if (side === "right") {
    return Position.Right;
  }
  if (side === "bottom") {
    return Position.Bottom;
  }

  return Position.Left;
}

/** inputPortSide for the shared graph view. */

export function inputPortSide(data: FormalNodeData, port: NodePort): PortSide {
  if (data.kind === "state" && port.kind === "index") {
    return "top";
  }
  if (data.kind === "register" && port.kind === "trigger") {
    return "top";
  }
  if (data.kind === "effect" && port.kind === "trigger") {
    return "top";
  }
  if (
    data.kind === "trigger" &&
    data.triggerType === "timeline" &&
    port.kind === "trigger"
  ) {
    return "top";
  }

  return "left";
}

/** outputPortSide for the shared graph view. */

export function outputPortSide(data: FormalNodeData): PortSide {
  if (data.kind === "trigger") {
    return "bottom";
  }

  return "right";
}

/** coordinateOnSide for the shared graph view. */

function coordinateOnSide(
  side: PortSide,
  index: number,
  count: number,
  layout: Layout,
  align: PortAlign,
) {
  const spacing = layout.width === layout.height && layout.radius === layout.width / 2 ? 14 : GRID;
  const centerX = layout.width / 2;
  const centerY = layout.height / 2;
  const offset =
    align === "start" ? index * spacing : (index - (count - 1) / 2) * spacing;
  const startOffset = GRID * 1.5;

  const center = side === "top" || side === "bottom" ? centerX : centerY;
  return boundary(layout, side, (align === "start" ? startOffset : center) + offset);
}

/** positionPorts for the shared graph view. */

export function positionPorts(
  data: FormalNodeData,
  ports: NodePort[],
  layout: Layout,
  sideResolver: (data: FormalNodeData, port: NodePort) => PortSide,
  alignResolver: (data: FormalNodeData, side: PortSide) => PortAlign = () =>
    "center",
): PositionedPort[] {
  const sideCounts = ports.reduce<Record<PortSide, number>>(
    (counts, port) => {
      counts[sideResolver(data, port)] += 1;
      return counts;
    },
    { top: 0, right: 0, bottom: 0, left: 0 },
  );
  const sideIndexes: Record<PortSide, number> = {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };

  return ports.map((port) => {
    const side = sideResolver(data, port);
    const index = sideIndexes[side];
    sideIndexes[side] += 1;
    const position = coordinateOnSide(
      side,
      index,
      sideCounts[side],
      layout,
      alignResolver(data, side),
    );

    return {
      handlePosition: portSideToHandlePosition(side),
      port,
      ...position,
    };
  });
}

/** inputPortAlign for the shared graph view. */

export function inputPortAlign(
  data: FormalNodeData,
  side: PortSide,
): PortAlign {
  if (
    data.kind === "trigger" &&
    data.triggerType === "timeline" &&
    side === "top"
  ) {
    return "start";
  }

  return "center";
}

/** modeSymbol for the shared graph view. */

export function modeSymbol(data: FormalNodeData) {
  return data.params.find((param) => param.id === "mode")?.value ?? "+";
}

/** portClass for the shared graph view. */

export function portClass(kind: PortKind) {
  const classes = ["nodePort"];

  if (kind === "index") classes.push("nodePort-index");
  else if (kind === "value") {
    classes.push("nodePort-value");
  } else if (kind === "trigger") {
    classes.push("nodePort-trigger");
  } else if (kind === "effect") {
    classes.push("nodePort-effect");
  } else {
    classes.push("nodePort-pulse");
  }

  return classes.join(" ");
}

/** canConnectMultiple for the shared graph view. */

function canConnectMultiple(direction: "input" | "output", kind: PortKind) {
  if (direction === "output") {
    return true;
  }

  return kind === "trigger" || kind === "effect";
}

/** PortGlyph for the shared graph view. */

export function PortGlyph(props: {
  direction: "input" | "output";
  port: NodePort;
  x: number;
  y: number;
}) {
  const className = [
    portClass(props.port.kind),
    props.direction === "input" ? "nodePort-input" : "",
    canConnectMultiple(props.direction, props.port.kind)
      ? "nodePort-multi"
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  const square = canConnectMultiple(props.direction, props.port.kind);
  const size = PORT_RADIUS * 2;
  /** Draw the same contour twice to keep the separation stroke outside the color. */
  function glyph(classes: string) {
    return square ? (
      <rect className={classes} height={size} width={size}
        x={props.x - PORT_RADIUS} y={props.y - PORT_RADIUS} />
    ) : (
      <circle className={classes} cx={props.x} cy={props.y} r={PORT_RADIUS} />
    );
  }
  const focus = useContext(PortFocus);
  return <g style={{opacity:"max(var(--port-min, 1), "+(focus[props.direction + props.port.id]??1)+")"}}>{glyph("nodePort portOutline")}{glyph(className)}</g>;
}

/** Mount invisible hit areas at the same points as the SVG glyphs. */
export function PortHandles({ entries, type }: {
  entries: PositionedPort[];
  type: "target" | "source";
}) {
  return entries.map(({port, handlePosition, x, y}) => (
    <Handle key={port.id} className="hiddenHandle" title={port.id} id={port.id}
      position={handlePosition} style={centeredHandle(x,y)} type={type} />
  ));
}
