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

function size(width: number, height: number) {
  return [
    parameter('width', 'width', String(width), false),
    parameter('height', 'height', String(height), false),
  ];
}

function port(id: string, kind: EdgeKind): NodePort {
  return { id, kind };
}

function ports(ids: string[], kind: EdgeKind): NodePort[] {
  return ids.map((id) => port(id, kind));
}

function stateInputs(hasOwner = false): NodePort[] {
  return hasOwner ? [port('owner', 'value'), port('effect', 'effect')] : [port('effect', 'effect')];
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

function scopeNode(id: string, label: string, x: number, y: number, width: number, height: number) {
  return node(id, label, 'scope', ports(['owner'], 'value'), [], [
    ...position(x, y),
    ...size(width, height),
  ]);
}

export const sampleGraph: SystemGraph = {
  nodes: [
    scopeNode('actor-scope', '', 32, 448, 752, 416),
    scopeNode('target-scope', '', 1616, 576, 624, 320),
    node('manual', 'Manual', 'trigger', [], ports(['trigger'], 'trigger'), position(656, 288), undefined, undefined, undefined, undefined, 'interactive'),
    node('skill-timeline', 'Skill Timeline', 'trigger', ports(['trigger'], 'trigger'), ports(['store', 'hit0', 'hit1'], 'trigger'), position(640, 512), undefined, undefined, undefined, undefined, 'timeline', [
      { id: 'tl-store-0', label: 'store', port: 'store', tick: 0 },
      { id: 'tl-hit-0', label: 'hit0', port: 'hit0', tick: 0 },
      { id: 'tl-hit-1', label: 'hit1', port: 'hit1', tick: 60 },
    ]),
    node('attacker', 'Attacker', 'state', stateInputs(), ports(['value'], 'value'), [
      ...position(496, 416),
    ], { Attack: 120 }),
    node('target', 'Target', 'state', stateInputs(), ports(['value'], 'value'), [
      ...position(1456, 544),
    ], { Life: 1000, Armor: 30, Alive: true }),
    node('attack', 'Attack', 'state', stateInputs(), ports(['value'], 'value'), [
      ...position(96, 640),
      parameter('min', 'min', '0', false),
      parameter('max', 'max', '999', false),
    ], undefined, 0, 999),
    node('life', 'Life', 'state', stateInputs(), ports(['value'], 'value'), [
      ...position(1680, 640),
      parameter('min', 'min', '0', false),
      parameter('max', 'max', '1000', false),
    ], undefined, 0, 1000),
    node('power', 'Power', 'constant', [], ports(['value'], 'value'), [
      ...position(128, 768),
      parameter('value', 'value', '2.4'),
    ], undefined, undefined, undefined, '2.4'),
    node('armor', 'Armor', 'state', stateInputs(), ports(['value'], 'value'), [
      ...position(1712, 800),
      parameter('min', 'min', '0', false),
    ], undefined, 0),
    node('zero', 'Zero', 'constant', [], ports(['value'], 'value'), [
      ...position(1712, 768),
      parameter('value', 'value', '0', false),
    ], undefined, undefined, undefined, '0'),
    node('false', 'False', 'constant', [], ports(['value'], 'value'), [
      ...position(1840, 768),
      parameter('value', 'value', 'false', false),
    ], undefined, undefined, undefined, 'false'),
    operatorNode('multiply', 'Multiply', 'multiply', 256, 640),
    operatorNode('subtract', 'Subtract', 'subtract', 384, 640),
    operatorNode('negate', 'Negate', 'negate', 512, 640),
    operatorNode('lte', 'Life <= Zero', 'lessOrEqual', 1840, 640),
    node('damage-register', 'Damage Register', 'register', [port('value', 'value'), port('trigger', 'trigger')], ports(['value'], 'value'), [
      ...position(640, 640),
    ], 0),
    node('damage-effect', 'Damage Effect', 'effect', [port('value', 'value'), port('trigger', 'trigger')], ports(['effect'], 'effect'), [
      ...position(656, 640),
      parameter('mode', 'mode', '+', false),
    ]),
    node('death-trigger', 'Death Trigger', 'trigger', ports(['value'], 'value'), ports(['trigger'], 'trigger'), [
      ...position(1968, 640),
      parameter('when', 'when', 'true', false),
    ], false, undefined, undefined, undefined, 'truth'),
    node('death-effect', 'Death Effect', 'effect', [port('value', 'value'), port('trigger', 'trigger')], ports(['effect'], 'effect'), [
      ...position(1968, 768),
      parameter('mode', 'mode', '=', false),
    ]),
    node('alive', 'Alive', 'state', stateInputs(), ports(['value'], 'value'), [
      ...position(2096, 768),
      parameter('type', 'type', 'boolean', false),
    ]),
  ],
  edges: [
    { id: 'e-attacker-actor-scope-owner', source: 'attacker', target: 'actor-scope', kind: 'value', sourceHandle: 'value', targetHandle: 'owner' },
    { id: 'e-target-target-scope-owner', source: 'target', target: 'target-scope', kind: 'value', sourceHandle: 'value', targetHandle: 'owner' },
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
