import type { EdgeKind, NodeKind, NodePort, OperatorType, SystemGraph, SystemNode, TimelinePort, TriggerType } from '../types';

function parameter(id: string, label: string, value: string, editable = true) {
  return { id, label, value, editable };
}

function position(x: number, y: number) {
  return [
    parameter('x', 'x', String(x), false),
    parameter('y', 'y', String(y), false),
  ];
}

function port(id: string, kind: EdgeKind): NodePort {
  return { id, kind };
}

function ports(ids: string[], kind: EdgeKind): NodePort[] {
  return ids.map((id) => port(id, kind));
}

function node(
  id: string,
  label: string,
  kind: NodeKind,
  inputs: NodePort[],
  outputs: NodePort[],
  params: SystemNode['params'] = [],
  current?: number | boolean,
  min?: number,
  max?: number,
  displayValue?: string,
  triggerType?: TriggerType,
  timelinePorts?: TimelinePort[],
  operatorType?: OperatorType,
): SystemNode {
  const ports = operatorType ? operatorPorts(operatorType) : undefined;

  return {
    id,
    label,
    displayValue,
    kind,
    operatorType,
    triggerType,
    timelinePorts,
    inputs: ports?.inputs ?? inputs,
    outputs: ports?.outputs ?? outputs,
    params,
    current,
    min,
    max,
  };
}

function operatorPorts(operatorType: OperatorType) {
  if (operatorType === 'negate') {
    return { inputs: ports(['value'], 'value'), outputs: ports(['value'], 'value') };
  }

  return { inputs: ports(['a', 'b'], 'value'), outputs: ports(['value'], 'value') };
}

function operatorNode(id: string, label: string, operatorType: OperatorType, x: number, y: number) {
  return node(id, label, 'operator', [], [], position(x, y), undefined, undefined, undefined, undefined, undefined, undefined, operatorType);
}

export const sampleGraph: SystemGraph = {
  nodes: [
    node('manual', 'Manual', 'trigger', [], ports(['trigger'], 'trigger'), position(576, 32), undefined, undefined, undefined, undefined, 'interactive'),
    node('skill-timeline', 'Skill Timeline', 'trigger', ports(['trigger'], 'trigger'), ports(['store', 'hit0', 'hit1'], 'trigger'), position(576, 160), undefined, undefined, undefined, undefined, 'timeline', [
      { id: 'tl-store-0', label: 'store', port: 'store', tick: 0 },
      { id: 'tl-hit-0', label: 'hit0', port: 'hit0', tick: 0 },
      { id: 'tl-hit-1', label: 'hit1', port: 'hit1', tick: 60 },
    ]),
    node('attack', 'Attack', 'state', ports(['effect'], 'effect'), ports(['value'], 'value'), [
      ...position(32, 288),
      parameter('min', 'min', '0', false),
      parameter('max', 'max', '999', false),
    ], 120, 0, 999),
    node('life', 'Life', 'state', ports(['effect'], 'effect'), ports(['value'], 'value'), [
      ...position(864, 288),
      parameter('min', 'min', '0', false),
      parameter('max', 'max', '1000', false),
    ], 1000, 0, 1000),
    node('power', 'Power', 'constant', [], ports(['value'], 'value'), [
      ...position(64, 416),
      parameter('value', 'value', '2.4'),
    ], undefined, undefined, undefined, '2.4'),
    node('armor', 'Armor', 'constant', [], ports(['value'], 'value'), [
      ...position(192, 416),
      parameter('value', 'value', '30'),
    ], undefined, undefined, undefined, '30'),
    node('zero', 'Zero', 'constant', [], ports(['value'], 'value'), [
      ...position(896, 416),
      parameter('value', 'value', '0', false),
    ], undefined, undefined, undefined, '0'),
    node('false', 'False', 'constant', [], ports(['value'], 'value'), [
      ...position(1024, 416),
      parameter('value', 'value', 'false', false),
    ], undefined, undefined, undefined, 'false'),
    operatorNode('multiply', 'Multiply', 'multiply', 192, 288),
    operatorNode('subtract', 'Subtract', 'subtract', 320, 288),
    operatorNode('negate', 'Negate', 'negate', 448, 288),
    operatorNode('lte', 'Life <= Zero', 'lessOrEqual', 1024, 288),
    node('damage-register', 'Damage Register', 'register', [port('value', 'value'), port('trigger', 'trigger')], ports(['value'], 'value'), [
      ...position(576, 288),
    ], 0),
    node('damage-effect', 'Damage Effect', 'effect', [port('value', 'value'), port('trigger', 'trigger')], ports(['effect'], 'effect'), [
      ...position(736, 288),
      parameter('mode', 'mode', '+', false),
    ]),
    node('death-trigger', 'Death Trigger', 'trigger', ports(['value'], 'value'), ports(['trigger'], 'trigger'), [
      ...position(1152, 288),
      parameter('when', 'when', 'true', false),
    ], false, undefined, undefined, undefined, 'truth'),
    node('death-effect', 'Death Effect', 'effect', [port('value', 'value'), port('trigger', 'trigger')], ports(['effect'], 'effect'), [
      ...position(1152, 416),
      parameter('mode', 'mode', '=', false),
    ]),
    node('alive', 'Alive', 'state', ports(['effect'], 'effect'), ports(['value'], 'value'), [
      ...position(1280, 416),
      parameter('type', 'type', 'boolean', false),
    ], true),
  ],
  edges: [
    { id: 'e-manual-timeline', source: 'manual', target: 'skill-timeline', kind: 'trigger', sourceHandle: 'trigger', targetHandle: 'trigger' },
    { id: 'e-timeline-register-0', source: 'skill-timeline', target: 'damage-register', kind: 'trigger', sourceHandle: 'store', targetHandle: 'trigger' },
    { id: 'e-timeline-damage-0', source: 'skill-timeline', target: 'damage-effect', kind: 'trigger', sourceHandle: 'hit0', targetHandle: 'trigger' },
    { id: 'e-timeline-damage-1', source: 'skill-timeline', target: 'damage-effect', kind: 'trigger', sourceHandle: 'hit1', targetHandle: 'trigger' },
    { id: 'e-attack-mul', source: 'attack', target: 'multiply', kind: 'value', sourceHandle: 'value', targetHandle: 'a' },
    { id: 'e-power-mul', source: 'power', target: 'multiply', kind: 'value', sourceHandle: 'value', targetHandle: 'b' },
    { id: 'e-mul-sub', source: 'multiply', target: 'subtract', kind: 'value', sourceHandle: 'value', targetHandle: 'a' },
    { id: 'e-armor-sub', source: 'armor', target: 'subtract', kind: 'value', sourceHandle: 'value', targetHandle: 'b' },
    { id: 'e-sub-negate', source: 'subtract', target: 'negate', kind: 'value', sourceHandle: 'value', targetHandle: 'value' },
    { id: 'e-negate-register', source: 'negate', target: 'damage-register', kind: 'value', sourceHandle: 'value', targetHandle: 'value' },
    { id: 'e-register-effect', source: 'damage-register', target: 'damage-effect', kind: 'value', sourceHandle: 'value', targetHandle: 'value' },
    { id: 'e-effect-life', source: 'damage-effect', target: 'life', kind: 'effect', sourceHandle: 'effect', targetHandle: 'effect' },
    { id: 'e-life-lte', source: 'life', target: 'lte', kind: 'value', sourceHandle: 'value', targetHandle: 'a' },
    { id: 'e-zero-lte', source: 'zero', target: 'lte', kind: 'value', sourceHandle: 'value', targetHandle: 'b' },
    { id: 'e-lte-death-trigger', source: 'lte', target: 'death-trigger', kind: 'value', sourceHandle: 'value', targetHandle: 'value' },
    { id: 'e-death-trigger-death', source: 'death-trigger', target: 'death-effect', kind: 'trigger', sourceHandle: 'trigger', targetHandle: 'trigger' },
    { id: 'e-false-death', source: 'false', target: 'death-effect', kind: 'value', sourceHandle: 'value', targetHandle: 'value' },
    { id: 'e-death-alive', source: 'death-effect', target: 'alive', kind: 'effect', sourceHandle: 'effect', targetHandle: 'effect' },
  ],
};
