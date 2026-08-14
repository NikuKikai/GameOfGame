import type { NodeKind, SystemGraph, SystemNode, TimelinePort, TriggerType } from '../types';

function parameter(id: string, label: string, value: string, editable = true) {
  return { id, label, value, editable };
}

function node(
  id: string,
  label: string,
  kind: NodeKind,
  inputs: string[],
  outputs: string[],
  params: SystemNode['params'] = [],
  current?: number | boolean,
  min?: number,
  max?: number,
  displayValue?: string,
  triggerType?: TriggerType,
  timelinePorts?: TimelinePort[],
): SystemNode {
  return {
    id,
    label,
    displayValue,
    kind,
    triggerType,
    timelinePorts,
    inputs,
    outputs,
    params,
    current,
    min,
    max,
  };
}

export const sampleGraph: SystemGraph = {
  nodes: [
    node('manual', 'Manual', 'trigger', [], ['trigger'], [], undefined, undefined, undefined, undefined, 'interactive'),
    node('skill-timeline', 'Skill Timeline', 'trigger', ['trigger'], ['hit0', 'hit1'], [], undefined, undefined, undefined, undefined, 'timeline', [
      { id: 'tl-hit-0', label: 'hit0', port: 'hit0', tick: 0 },
      { id: 'tl-hit-1', label: 'hit1', port: 'hit1', tick: 60 },
    ]),
    node('attack', 'Attack', 'state', ['effect'], ['value'], [
      parameter('min', 'min', '0', false),
      parameter('max', 'max', '999', false),
    ], 120, 0, 999),
    node('life', 'Life', 'state', ['effect'], ['value'], [
      parameter('min', 'min', '0', false),
      parameter('max', 'max', '1000', false),
    ], 1000, 0, 1000),
    node('power', 'Power', 'constant', [], ['value'], [
      parameter('value', 'value', '2.4'),
    ], undefined, undefined, undefined, '2.4'),
    node('armor', 'Armor', 'constant', [], ['value'], [
      parameter('value', 'value', '30'),
    ], undefined, undefined, undefined, '30'),
    node('zero', 'Zero', 'constant', [], ['value'], [
      parameter('value', 'value', '0', false),
    ], undefined, undefined, undefined, '0'),
    node('false', 'False', 'constant', [], ['value'], [
      parameter('value', 'value', 'false', false),
    ], undefined, undefined, undefined, 'false'),
    node('multiply', '×', 'operator', ['a', 'b'], ['value']),
    node('subtract', '−', 'operator', ['a', 'b'], ['value']),
    node('negative', '−', 'operator', ['a'], ['value']),
    node('lte', '≤', 'operator', ['a', 'b'], ['value']),
    node('damage-effect', 'Damage Effect', 'effect', ['value', 'trigger'], ['effect'], [
      parameter('mode', 'mode', '+', false),
    ]),
    node('death-trigger', 'Death Trigger', 'trigger', ['value'], ['trigger'], [
      parameter('when', 'when', 'true', false),
    ], false, undefined, undefined, undefined, 'truth'),
    node('death-effect', 'Death Effect', 'effect', ['value', 'trigger'], ['effect'], [
      parameter('mode', 'mode', '=', false),
    ]),
    node('alive', 'Alive', 'state', ['effect'], ['value'], [
      parameter('type', 'type', 'boolean', false),
    ], true),
  ],
  edges: [
    { id: 'e-manual-timeline', source: 'manual', target: 'skill-timeline', kind: 'trigger', sourceHandle: 'trigger', targetHandle: 'trigger' },
    { id: 'e-timeline-damage-0', source: 'skill-timeline', target: 'damage-effect', kind: 'trigger', sourceHandle: 'hit0', targetHandle: 'trigger' },
    { id: 'e-timeline-damage-1', source: 'skill-timeline', target: 'damage-effect', kind: 'trigger', sourceHandle: 'hit1', targetHandle: 'trigger' },
    { id: 'e-attack-mul', source: 'attack', target: 'multiply', kind: 'value', sourceHandle: 'value', targetHandle: 'a' },
    { id: 'e-power-mul', source: 'power', target: 'multiply', kind: 'value', sourceHandle: 'value', targetHandle: 'b' },
    { id: 'e-mul-sub', source: 'multiply', target: 'subtract', kind: 'value', sourceHandle: 'value', targetHandle: 'a' },
    { id: 'e-armor-sub', source: 'armor', target: 'subtract', kind: 'value', sourceHandle: 'value', targetHandle: 'b' },
    { id: 'e-sub-negative', source: 'subtract', target: 'negative', kind: 'value', sourceHandle: 'value', targetHandle: 'a' },
    { id: 'e-negative-effect', source: 'negative', target: 'damage-effect', kind: 'value', sourceHandle: 'value', targetHandle: 'value' },
    { id: 'e-effect-life', source: 'damage-effect', target: 'life', kind: 'effect', sourceHandle: 'effect', targetHandle: 'effect' },
    { id: 'e-life-lte', source: 'life', target: 'lte', kind: 'value', sourceHandle: 'value', targetHandle: 'a' },
    { id: 'e-zero-lte', source: 'zero', target: 'lte', kind: 'value', sourceHandle: 'value', targetHandle: 'b' },
    { id: 'e-lte-death-trigger', source: 'lte', target: 'death-trigger', kind: 'value', sourceHandle: 'value', targetHandle: 'value' },
    { id: 'e-death-trigger-death', source: 'death-trigger', target: 'death-effect', kind: 'trigger', sourceHandle: 'trigger', targetHandle: 'trigger' },
    { id: 'e-false-death', source: 'false', target: 'death-effect', kind: 'value', sourceHandle: 'value', targetHandle: 'value' },
    { id: 'e-death-alive', source: 'death-effect', target: 'alive', kind: 'effect', sourceHandle: 'effect', targetHandle: 'effect' },
  ],
};
