import { Handle, Position, useReactFlow } from '@xyflow/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useEffect, useState } from 'react';
import type { FormalNodeData } from '../../types';
import { useWorkbenchStore } from '../../store/useWorkbenchStore';

const GRID_SIZE = 16;
const MIN_SCOPE_WIDTH = GRID_SIZE * 9;
const MIN_SCOPE_HEIGHT = GRID_SIZE * 7;

function numberParam(data: FormalNodeData, id: string, fallback: number) {
  const value = Number(data.params.find((param) => param.id === id)?.value);

  return Number.isFinite(value) ? value : fallback;
}

export function ScopeNode({ data }: { data: FormalNodeData }) {
  const { getZoom } = useReactFlow();
  const updateNodeSize = useWorkbenchStore((state) => state.updateNodeSize);
  const width = numberParam(data, 'width', 320);
  const height = numberParam(data, 'height', 224);
  const [previewSize, setPreviewSize] = useState({ width, height });
  const label = data.displayValue ?? 'undefined';
  const isUnbound = label === 'undefined';

  useEffect(() => {
    setPreviewSize({ width, height });
  }, [height, width]);

  function beginResize(event: ReactPointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);

    const start = {
      x: event.clientX,
      y: event.clientY,
      width: previewSize.width,
      height: previewSize.height,
    };
    let committedSize = {
      width: previewSize.width,
      height: previewSize.height,
    };

    function resize(moveEvent: PointerEvent) {
      const zoom = getZoom();
      const nextWidth = Math.max(
        MIN_SCOPE_WIDTH,
        Math.round((start.width + (moveEvent.clientX - start.x) / zoom) / GRID_SIZE) * GRID_SIZE,
      );
      const nextHeight = Math.max(
        MIN_SCOPE_HEIGHT,
        Math.round((start.height + (moveEvent.clientY - start.y) / zoom) / GRID_SIZE) * GRID_SIZE,
      );

      committedSize = { width: nextWidth, height: nextHeight };
      setPreviewSize(committedSize);
    }

    function endResize() {
      window.removeEventListener('pointermove', resize);
      window.removeEventListener('pointerup', endResize);
      updateNodeSize(data.nodeId, committedSize);
    }

    window.addEventListener('pointermove', resize);
    window.addEventListener('pointerup', endResize);
  }

  return (
    <div className="scopeNode" style={previewSize} title={data.label}>
      <div className={`scopeNodeLabel${isUnbound ? ' unbound' : ''}`}>{label}</div>
      <div className="scopeResizeHandle nodrag" onPointerDown={beginResize} title="Resize scope." />
      <Handle
        className="hiddenHandle"
        id="owner"
        position={Position.Left}
          style={{ left: -2.5, top: previewSize.height / 2 - 2.5 }}
        type="target"
      />
    </div>
  );
}
