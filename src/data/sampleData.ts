import type {
  ActionDefinition,
  ActorDefinition,
  DamageModelDefinition,
  GraphNodeKind,
  PipelineDefinition,
  SourceTemplateDefinition,
  StatusTemplateDefinition,
  ValueInstanceDefinition,
  ValueTypeDefinition,
} from '../types';

function graphNode(
  id: string,
  label: string,
  detail: string,
  kind: GraphNodeKind,
  inputs: string[],
  outputs: string[],
  params: Array<{ id: string; label: string; value: string; editable?: boolean }> = [],
) {
  return {
    id,
    label,
    detail,
    kind,
    inputs,
    outputs,
    params: params.map((param) => ({
      ...param,
      editable: param.editable ?? true,
    })),
  };
}

export const valueTypes: ValueTypeDefinition[] = [
  {
    id: 'life',
    label: 'Life',
    range: '0..max',
    persistent: true,
    inputSlots: ['delta', 'set', 'multiplier'],
    thresholds: ['zero'],
    notes: ['Primary defeat resource', 'Receives final loss from damage pipelines'],
  },
  {
    id: 'attack',
    label: 'Attack',
    range: '0..max',
    persistent: true,
    inputSlots: ['set', 'multiplier'],
    thresholds: [],
    notes: ['Offensive stat', 'Usually produced by growth and equipment subgraphs'],
  },
  {
    id: 'armor',
    label: 'Armor',
    range: '0..max',
    persistent: true,
    inputSlots: ['set', 'multiplier'],
    thresholds: [],
    notes: ['Defensive stat', 'Read by physical intake and damage models'],
  },
];

export const sourceTemplates: SourceTemplateDefinition[] = [
  {
    id: 'manual-cast',
    label: 'Manual Cast',
    category: 'manual',
    summary: ['User trigger', 'Used by toolbar source controls'],
  },
  {
    id: 'ai-cast',
    label: 'AI Cast',
    category: 'ai',
    summary: ['Simulation trigger', 'Shares the same action graph'],
  },
];

export const damageModels: DamageModelDefinition[] = [];

export const pipelineTemplates: PipelineDefinition[] = [
  {
    id: 'life-pipeline-template',
    label: 'Life Intake',
    inputType: 'physicalDamage',
    outputType: 'lifeDelta',
    writesTo: 'life',
    nodes: [
      graphNode('life-receiver', 'physicalDamage', 'receiver', 'receiver', [], ['damage'], [
        { id: 'type', label: 'type', value: 'physicalDamage', editable: false },
      ]),
      graphNode('life-armor', 'Armor', 'target.armor', 'read', [], ['armor'], [
        { id: 'armor', label: 'read', value: 'target.armor', editable: false },
      ]),
      graphNode('life-sub', '−', 'damage - armor', 'operator', ['a', 'b'], ['out']),
      graphNode('life-out', 'Life Delta', 'write to life', 'output', ['delta'], ['target.life'], [
        { id: 'mode', label: 'mode', value: 'delta', editable: false },
      ]),
    ],
    edges: [
      { id: 'life-e1', source: 'life-receiver', target: 'life-sub', sourceHandle: 'damage', targetHandle: 'a' },
      { id: 'life-e2', source: 'life-armor', target: 'life-sub', sourceHandle: 'armor', targetHandle: 'b' },
      { id: 'life-e3', source: 'life-sub', target: 'life-out', sourceHandle: 'out', targetHandle: 'delta' },
    ],
  },
  {
    id: 'attack-growth-template',
    label: 'Attack Growth',
    inputType: 'growth',
    outputType: 'attackStat',
    writesTo: 'attack',
    nodes: [
      graphNode('growth-base', 'Base', 'base attack', 'growth', [], ['base'], [
        { id: 'atk', label: 'atk', value: '90' },
      ]),
      graphNode('growth-level', 'Level Curve', 'level scaling', 'model', ['base'], ['leveled'], [
        { id: 'level', label: 'level', value: '18' },
        { id: 'rate', label: 'rate', value: '3.2' },
      ]),
      graphNode('growth-gear', 'Weapon', 'equipment bonus', 'modifier', ['leveled'], ['final'], [
        { id: 'bonus', label: 'bonus', value: '24' },
      ]),
      graphNode('growth-out', 'Attack', 'final attack stat', 'output', ['final'], ['source.attack'], [
        { id: 'mode', label: 'mode', value: 'set', editable: false },
      ]),
    ],
    edges: [
      { id: 'growth-e1', source: 'growth-base', target: 'growth-level' },
      { id: 'growth-e2', source: 'growth-level', target: 'growth-gear' },
      { id: 'growth-e3', source: 'growth-gear', target: 'growth-out' },
    ],
  },
];

export const statusTemplates: StatusTemplateDefinition[] = [];

export const actors: ActorDefinition[] = [
  {
    id: 'actor-a',
    label: 'Operator A',
    valueInstanceIds: ['actor-a-life'],
    actionIds: ['burst-slash'],
  },
  {
    id: 'actor-b',
    label: 'Target B',
    valueInstanceIds: ['actor-b-life'],
    actionIds: [],
  },
];

export const valueInstances: ValueInstanceDefinition[] = [
  {
    id: 'actor-a-life',
    actorId: 'actor-a',
    valueTypeId: 'life',
    label: 'A.life',
    current: 1000,
    min: 0,
    max: 1000,
    incomingPipelineId: 'life-pipeline-template',
    thresholdPipelineId: '',
  },
  {
    id: 'actor-b-life',
    actorId: 'actor-b',
    valueTypeId: 'life',
    label: 'B.life',
    current: 1200,
    min: 0,
    max: 1200,
    incomingPipelineId: 'life-pipeline-template',
    thresholdPipelineId: '',
  },
];

export const actions: ActionDefinition[] = [
  {
    id: 'burst-slash',
    actorId: 'actor-a',
    label: 'Burst Slash',
    sourceTemplateId: 'manual-cast',
    timeline: {
      windup: 0.35,
      hit: 0.35,
      recover: 0.8,
      cooldown: 8,
    },
    reads: ['source.attack', 'target.armor'],
    outputs: [
      {
        id: 'burst-life',
        payloadType: 'physicalDamage',
        targetValueTypeId: 'life',
        detail: '240% attack scaling',
      },
    ],
    nodes: [
      graphNode('source', 'Source', 'manual-cast or ai-cast', 'source', [], ['trigger'], [
        { id: 'actor', label: 'actor', value: 'Operator A', editable: false },
      ]),
      graphNode('windup', 'Windup', '0.35s', 'timeline', ['trigger'], ['ready'], [
        { id: 'sec', label: 'sec', value: '0.35' },
      ]),
      graphNode('hit', 'Hit', 'emits payloads', 'event', ['ready'], ['physicalDamage'], [
        { id: 'frame', label: 'sec', value: '0.35' },
      ]),
      graphNode('life-output', 'Output', 'to target.life', 'output', ['physicalDamage'], ['target.life'], [
        { id: 'payload', label: 'type', value: 'physicalDamage', editable: false },
        { id: 'power', label: 'power', value: '2.4' },
      ]),
    ],
    edges: [
      { id: 'burst-e1', source: 'source', target: 'windup' },
      { id: 'burst-e2', source: 'windup', target: 'hit' },
      { id: 'burst-e3', source: 'hit', target: 'life-output' },
    ],
  },
];
