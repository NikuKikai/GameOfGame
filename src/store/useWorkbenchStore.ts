import { create } from 'zustand';
import {
  actions,
  actors,
  damageModels,
  pipelineTemplates,
  sourceTemplates,
  statusTemplates,
  valueInstances,
  valueTypes,
} from '../data/sampleData';
import type {
  ActionDefinition,
  ActorDefinition,
  DamageModelDefinition,
  FocusSelection,
  LogEntry,
  PipelineDefinition,
  SourceTemplateDefinition,
  StatusTemplateDefinition,
  ValueInstanceDefinition,
  ValueTypeDefinition,
} from '../types';

type WorkbenchState = {
  valueTypes: ValueTypeDefinition[];
  valueInstances: ValueInstanceDefinition[];
  damageModels: DamageModelDefinition[];
  pipelineTemplates: PipelineDefinition[];
  statusTemplates: StatusTemplateDefinition[];
  sourceTemplates: SourceTemplateDefinition[];
  actors: ActorDefinition[];
  actions: ActionDefinition[];
  sourceActorId: string;
  targetActorId: string;
  focus: FocusSelection;
  log: LogEntry[];
  selectFocus: (focus: FocusSelection) => void;
  selectSourceActor: (actorId: string) => void;
  selectTargetActor: (actorId: string) => void;
  updateNodeParameter: (nodeId: string, parameterId: string, value: string) => void;
  triggerBurstSlash: () => void;
  resetSample: () => void;
};

const initialValueInstances = valueInstances.map((entry) => ({ ...entry }));
const initialFocus: FocusSelection = {
  mode: 'commonOverview',
};

function buildLog(label: string): LogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label,
  };
}

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  valueTypes,
  valueInstances: initialValueInstances,
  damageModels,
  pipelineTemplates,
  statusTemplates,
  sourceTemplates,
  actors,
  actions,
  sourceActorId: 'actor-a',
  targetActorId: 'actor-b',
  focus: initialFocus,
  log: [
    buildLog('Sample loaded'),
    buildLog('Focus: Common Overview'),
  ],
  selectFocus: (focus) => set({ focus }),
  selectSourceActor: (actorId) => set({ sourceActorId: actorId }),
  selectTargetActor: (actorId) => set({ targetActorId: actorId }),
  updateNodeParameter: (nodeId, parameterId, value) =>
    set((state) => ({
      actions: state.actions.map((action) => ({
        ...action,
        nodes: action.nodes.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                params: node.params.map((param) =>
                  param.id === parameterId ? { ...param, value } : param,
                ),
              }
            : node,
        ),
      })),
      pipelineTemplates: state.pipelineTemplates.map((pipeline) => ({
        ...pipeline,
        nodes: pipeline.nodes.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                params: node.params.map((param) =>
                  param.id === parameterId ? { ...param, value } : param,
                ),
              }
            : node,
        ),
      })),
    })),
  triggerBurstSlash: () => {
    const { valueInstances: currentValues, targetActorId } = get();

    const nextValues = currentValues.map((entry) => ({ ...entry }));
    const life = nextValues.find(
      (entry) => entry.actorId === targetActorId && entry.valueTypeId === 'life',
    );
    if (!life) {
      return;
    }

    const lifeLoss = 216;

    life.current = Math.max(life.min, life.current - lifeLoss);

    const nextLog = [
      buildLog(`Burst Slash -> ${targetActorId}.life -${lifeLoss}`),
    ];

    set((state) => ({
      valueInstances: nextValues,
      log: [...nextLog, ...state.log].slice(0, 10),
    }));
  },
  resetSample: () =>
    set({
      valueInstances: valueInstances.map((entry) => ({ ...entry })),
      sourceActorId: 'actor-a',
      targetActorId: 'actor-b',
      focus: initialFocus,
      log: [buildLog('Sample reset'), buildLog('Focus: Common Overview')],
    }),
}));
