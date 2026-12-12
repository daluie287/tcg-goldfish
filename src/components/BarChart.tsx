"use client";

/** Single-series bar chart (SVG). Values are direct-labelled; <title> gives hover tooltips. */
export function BarChart({ data, title, testId }: { data: { label: string; count: number }[]; title: string; testId: string }) {
  const W = 320;
  const H = 150;
  const pad = { l: 8, r: 8, t: 18, b: 22 };
  const max = Math.max(1, ...data.map((d) => d.count));
  const slot = (W - pad.l - pad.r) / data.length;
  const bw = Math.max(8, slot - 6);
  const plotH = H - pad.t - pad.b;
  return (
    <figure className="min-w-0" data-testid={testId}>
      <figcaption className="mb-1 text-sm font-bold">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-md" role="img" aria-label={title}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#475569" strokeWidth={1} />
        {data.map((d, i) => {
          const h = (d.count / max) * plotH;
          const x = pad.l + i * slot + (slot - bw) / 2;
          const y = H - pad.b - h;
          const r = Math.min(4, h / 2, bw / 2);
          // rounded top, square baseline
          const path =
            h <= 0
              ? ""
              : `M${x},${H - pad.b} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${H - pad.b} Z`;
          return (
            <g key={d.label}>
              <title>{`${d.label}: ${d.count} card${d.count === 1 ? "" : "s"}`}</title>
              <rect x={pad.l + i * slot} y={pad.t - 14} width={slot} height={plotH + 14} fill="transparent" />
              {path && <path d={path} fill="#fb923c" />}
              <text x={x + bw / 2} y={y - 4} textAnchor="middle" fontSize={11} fill="#e2e8f0">
                {d.count}
              </text>
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="#94a3b8">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
