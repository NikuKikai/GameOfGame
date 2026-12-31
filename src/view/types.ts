export type PortKind = "value" | "trigger" | "effect" | "pulse" | "index";
export type NodePort = { id: string; kind: PortKind };
export type OperatorType =
  "multiply" | "subtract" | keyof typeof import("../model").comparisons | "negate" | "add" | "div";
export type FormalNodeData = {
  nodeId: string;
  label: string;
  kind: string;
  triggerType?: string;
  operatorType?: OperatorType;
  inputs: NodePort[];
  outputs: NodePort[];
  params: { id: string; value: string }[];
  current: string;
  displayValue: string;
  timelinePorts: { id: string; port: string; tick: string }[];
  resize: (id: string, count: number) => void;
};
