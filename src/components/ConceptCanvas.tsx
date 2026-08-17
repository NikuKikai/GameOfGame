const colors = {
  value: '#5fc4ea',
  trigger: '#e8e2c8',
  effect: '#f0a35c',
  object: '#b8c2cc',
  frame: '#35576a',
  execution: '#6a6540',
};

function Arrow({
  d,
  color,
  dashed = false,
}: {
  d: string;
  color: string;
  dashed?: boolean;
}) {
  return (
    <path
      d={d}
      fill="none"
      markerEnd={`url(#arrow-${color.slice(1)})`}
      stroke={color}
      strokeDasharray={dashed ? '6 5' : undefined}
      strokeWidth="2.5"
    />
  );
}

function StateNode({
  x,
  y,
  label,
  value,
  width = 144,
}: {
  x: number;
  y: number;
  label: string;
  value?: string;
  width?: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect fill={colors.value} height="56" rx="28" width={width} />
      <text className="stateLabel" textAnchor="middle" x={width / 2} y={value ? 22 : 30}>
        {label}
      </text>
      {value ? (
        <text className="stateValue" textAnchor="middle" x={width / 2} y="40">
          {value}
        </text>
      ) : null}
    </g>
  );
}

function Box({
  x,
  y,
  width,
  height,
  label,
  value,
  stroke,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  value?: string;
  stroke: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect className="boxFill" height={height} rx="10" width={width} />
      <rect fill="none" height={height} rx="10" stroke={stroke} strokeWidth="2" width={width} />
      <text className="nodeLabel" textAnchor="middle" x={width / 2} y={value ? height / 2 - 8 : height / 2 + 1}>
        {label}
      </text>
      {value ? (
        <text className="nodeValue" textAnchor="middle" x={width / 2} y={height / 2 + 12}>
          {value}
        </text>
      ) : null}
    </g>
  );
}

export function ConceptCanvas() {
  return (
    <section style={{ flex: 1, minHeight: 0, overflow: 'auto', background: '#0a0d11' }}>
      <svg style={{ display: 'block', width: 1840, height: 980 }} viewBox="0 0 1840 980">
        <defs>
          {Object.values(colors).map((color) => (
            <marker id={`arrow-${color.slice(1)}`} key={color} markerHeight="8" markerWidth="8" orient="auto" refX="7" refY="4">
              <path d="M0,0 L8,4 L0,8 Z" fill={color} />
            </marker>
          ))}
        </defs>
        <style>
          {`
            .bg { fill: #0a0d11; }
            .boxFill { fill: #10161d; }
            .scopeFrame { fill: none; stroke: ${colors.frame}; stroke-dasharray: 8 6; stroke-width: 2; }
            .executionFrame { fill: none; stroke: ${colors.execution}; stroke-dasharray: 8 6; stroke-width: 2; }
            .scopeTab { fill: #122733; stroke: ${colors.frame}; stroke-width: 1.5; }
            .executionTab { fill: #2b2818; stroke: ${colors.execution}; stroke-width: 1.5; }
            .scopeLabel {
              fill: #6fbfdc;
              font: 700 12px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
              text-anchor: middle;
            }
            .executionLabel {
              fill: #d0c27a;
              font: 700 12px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
              text-anchor: middle;
            }
            .stateLabel {
              fill: #071016;
              font: 800 13px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
              dominant-baseline: middle;
            }
            .stateValue {
              fill: #31515f;
              font: 700 11px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
              dominant-baseline: middle;
            }
            .nodeLabel {
              fill: #d7dde4;
              font: 700 13px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
              dominant-baseline: middle;
            }
            .nodeValue {
              fill: #9eb1bf;
              font: 600 11px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
              dominant-baseline: middle;
            }
          `}
        </style>

        <rect className="bg" height="980" width="1840" />

        <StateNode label="Global State" value="objects" width={176} x={80} y={122} />
        <StateNode label="Main Actor" value="player object" width={176} x={80} y={278} />

        <Box height={86} label="Concat" stroke={colors.object} value="actor list" width={136} x={360} y={190} />
        <Box height={96} label="Iterator" stroke={colors.object} value="per actor" width={144} x={600} y={184} />
        <Box height={88} label="Player Input" stroke={colors.trigger} value="interactive" width={156} x={600} y={330} />
        <Box height={88} label="AI" stroke={colors.trigger} value="npc control" width={156} x={600} y={470} />
        <Box height={130} label="Spatial Plugin" stroke={colors.effect} value="objects + actor + control" width={214} x={846} y={332} />

        <rect className="scopeFrame" height="246" rx="18" width="360" x="1160" y="108" />
        <rect className="scopeTab" height="28" rx="8" width="120" x="1180" y="94" />
        <text className="scopeLabel" x="1240" y="112">Object Scope</text>
        <StateNode label="Attack" value="ref" width={120} x={1290} y={160} />
        <Box height={82} label="Timeline" stroke={colors.trigger} value="restart" width={164} x={1248} y={248} />

        <rect className="scopeFrame" height="246" rx="18" width="424" x="1160" y="436" />
        <rect className="scopeTab" height="28" rx="8" width="120" x="1180" y="422" />
        <text className="scopeLabel" x="1240" y="440">Object Scope</text>
        <StateNode label="Armor" value="ref" width={120} x={1218} y={494} />
        <StateNode label="Life" value="ref" width={120} x={1408} y={494} />

        <rect className="executionFrame" height="206" rx="18" width="238" x="1588" y="304" />
        <rect className="executionTab" height="28" rx="8" width="138" x="1608" y="290" />
        <text className="executionLabel" x="1677" y="308">Execution Scope</text>
        <Box height={56} label="Reg" stroke={colors.value} value="local" width={92} x={1660} y={360} />

        <Box height={56} label="Cast Start" stroke={colors.trigger} value="entry" width={132} x={1160} y={760} />
        <Box height={56} label="x" stroke={colors.object} value="pure" width={72} x={1340} y={704} />
        <Box height={56} label="-" stroke={colors.object} value="pure" width={72} x={1340} y={816} />
        <Box height={56} label="+" stroke={colors.effect} value="effect" width={72} x={1510} y={816} />

        <Arrow color={colors.object} d="M256 150 C300 150, 320 190, 360 218" />
        <Arrow color={colors.object} d="M256 306 C304 306, 324 250, 360 248" />
        <Arrow color={colors.object} d="M496 232 C536 232, 560 232, 600 232" />
        <Arrow color={colors.object} d="M744 232 C790 232, 820 332, 846 372" />
        <Arrow color={colors.object} d="M496 232 C672 232, 734 232, 846 390" />

        <Arrow color={colors.trigger} d="M744 232 C782 232, 784 370, 756 374 C724 378, 694 374, 756 374" dashed />
        <Arrow color={colors.trigger} d="M744 232 C794 232, 796 512, 756 514 C722 516, 692 514, 756 514" dashed />
        <Arrow color={colors.trigger} d="M756 374 C796 374, 814 386, 846 396" dashed />
        <Arrow color={colors.trigger} d="M756 514 C798 514, 816 426, 846 410" dashed />

        <Arrow color={colors.effect} d="M1060 372 C1100 372, 1124 232, 1160 232" />
        <Arrow color={colors.effect} d="M1060 410 C1104 410, 1124 556, 1160 556" />
        <Arrow color={colors.effect} d="M1060 396 C1120 396, 1136 760, 1160 788" dashed />

        <Arrow color={colors.trigger} d="M1292 788 C1340 788, 1390 330, 1248 290" dashed />
        <Arrow color={colors.trigger} d="M1412 290 C1480 290, 1590 320, 1660 388" dashed />
        <Arrow color={colors.trigger} d="M1292 788 C1420 788, 1510 788, 1546 816" dashed />

        <Arrow color={colors.value} d="M1410 188 C1450 188, 1484 188, 1340 732" />
        <Arrow color={colors.value} d="M1412 732 C1480 732, 1550 732, 1660 388" />
        <Arrow color={colors.value} d="M1752 388 C1790 388, 1800 816, 1412 844" />
        <Arrow color={colors.value} d="M1338 522 C1370 522, 1380 816, 1340 844" />
        <Arrow color={colors.value} d="M1412 844 C1450 844, 1474 844, 1510 844" />
        <Arrow color={colors.effect} d="M1582 844 C1620 844, 1640 560, 1528 522" />
      </svg>
    </section>
  );
}
