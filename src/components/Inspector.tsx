import { useWorkbenchStore } from '../store/useWorkbenchStore';

function DetailSection(props: { title: string; rows: string[] }) {
  return (
    <section className="detailSection">
      <div className="detailHeader">{props.title}</div>
      <div className="detailList">
        {props.rows.map((row) => (
          <div className="detailRow" key={row}>
            {row}
          </div>
        ))}
      </div>
    </section>
  );
}

export function Inspector() {
  const focus = useWorkbenchStore((state) => state.focus);
  const valueTypes = useWorkbenchStore((state) => state.valueTypes);
  const valueInstances = useWorkbenchStore((state) => state.valueInstances);
  const damageModels = useWorkbenchStore((state) => state.damageModels);
  const pipelines = useWorkbenchStore((state) => state.pipelineTemplates);
  const statusTemplates = useWorkbenchStore((state) => state.statusTemplates);
  const actions = useWorkbenchStore((state) => state.actions);
  const sourceTemplates = useWorkbenchStore((state) => state.sourceTemplates);
  const log = useWorkbenchStore((state) => state.log);

  if (focus.mode === 'commonOverview') {
    return (
      <aside className="inspector">
        <div className="panelHeader">Overview</div>
        <DetailSection title="Value Types" rows={valueTypes.map((entry) => entry.label)} />
        <DetailSection title="Pipelines" rows={pipelines.map((entry) => entry.label)} />
        <DetailSection title="Status" rows={statusTemplates.map((entry) => entry.label)} />
        <DetailSection title="Log" rows={log.map((entry) => entry.label)} />
      </aside>
    );
  }

  if (focus.mode === 'action') {
    const action = actions.find((entry) => entry.id === focus.actionId);
    const source = sourceTemplates.find((entry) => entry.id === action?.sourceTemplateId);

    if (!action) {
      return null;
    }

    return (
      <aside className="inspector">
        <div className="panelHeader">{action.label}</div>
        <DetailSection title="Source" rows={[source?.label ?? 'Unknown']} />
        <DetailSection
          title="Timeline"
          rows={[
            `Windup ${action.timeline.windup}s`,
            `Hit ${action.timeline.hit}s`,
            `Recover ${action.timeline.recover}s`,
            `Cooldown ${action.timeline.cooldown}s`,
          ]}
        />
        <DetailSection title="Reads" rows={action.reads} />
        <DetailSection
          title="Outputs"
          rows={action.outputs.map(
            (output) => `${output.payloadType} -> ${output.targetValueTypeId} / ${output.detail}`,
          )}
        />
        <DetailSection title="Log" rows={log.map((entry) => entry.label)} />
      </aside>
    );
  }

  if (focus.mode === 'valueType') {
    const valueType = valueTypes.find((entry) => entry.id === focus.valueTypeId);

    if (!valueType) {
      return null;
    }

    return (
      <aside className="inspector">
        <div className="panelHeader">{valueType.label}</div>
        <DetailSection title="Range" rows={[valueType.range]} />
        <DetailSection title="Inputs" rows={valueType.inputSlots} />
        <DetailSection title="Thresholds" rows={valueType.thresholds} />
        <DetailSection title="Notes" rows={valueType.notes} />
      </aside>
    );
  }

  if (focus.mode === 'valueInstance') {
    const valueInstance = valueInstances.find((entry) => entry.id === focus.valueInstanceId);
    const incoming = pipelines.find((entry) => entry.id === valueInstance?.incomingPipelineId);
    const threshold = pipelines.find((entry) => entry.id === valueInstance?.thresholdPipelineId);

    if (!valueInstance) {
      return null;
    }

    return (
      <aside className="inspector">
        <div className="panelHeader">{valueInstance.label}</div>
        <DetailSection
          title="Current"
          rows={[`${valueInstance.current} / ${valueInstance.max}`, `Min ${valueInstance.min}`]}
        />
        <DetailSection title="Incoming" rows={[incoming?.label ?? 'None']} />
        <DetailSection title="Threshold" rows={[threshold?.label ?? 'None']} />
      </aside>
    );
  }

  if (focus.mode === 'pipelineTemplate') {
    const pipeline = pipelines.find((entry) => entry.id === focus.pipelineId);

    if (!pipeline) {
      return null;
    }

    return (
      <aside className="inspector">
        <div className="panelHeader">{pipeline.label}</div>
        <DetailSection title="Input" rows={[pipeline.inputType]} />
        <DetailSection title="Output" rows={[pipeline.outputType, `Write ${pipeline.writesTo}`]} />
        <DetailSection
          title="Nodes"
          rows={pipeline.nodes.map((node) => `${node.label} / ${node.detail}`)}
        />
      </aside>
    );
  }

  if (focus.mode === 'damageModel') {
    const damageModel = damageModels.find((entry) => entry.id === focus.damageModelId);

    if (!damageModel) {
      return null;
    }

    return (
      <aside className="inspector">
        <div className="panelHeader">{damageModel.label}</div>
        <DetailSection title="Input" rows={[damageModel.inputType]} />
        <DetailSection title="Parameters" rows={damageModel.parameters} />
        <DetailSection title="Summary" rows={damageModel.summary} />
      </aside>
    );
  }

  const statusTemplate = statusTemplates.find(
    (entry) => entry.id === focus.statusTemplateId,
  );

  if (!statusTemplate) {
    return null;
  }

  return (
    <aside className="inspector">
      <div className="panelHeader">{statusTemplate.label}</div>
      <DetailSection title="Driver" rows={[statusTemplate.driverValueType]} />
      <DetailSection title="Outputs" rows={statusTemplate.outputs} />
      <DetailSection title="Summary" rows={statusTemplate.summary} />
    </aside>
  );
}
