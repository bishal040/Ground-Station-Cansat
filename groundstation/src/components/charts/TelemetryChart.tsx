import React, { useMemo } from 'react';

export interface ChartSeries {
  label: string;
  color: string;
  data: { t: number; v: number }[];
  unit?: string;
  decimals?: number;
}

interface TelemetryChartProps {
  title: string;
  unit: string;
  series: ChartSeries[];
  height?: number;
  darkTheme?: boolean;
  gs12Strict?: boolean;
  windowSeconds?: number | null; // null = full flight
  yMinFixed?: number;
  yMaxFixed?: number;
  badgeText?: string;
}

export const TelemetryChart: React.FC<TelemetryChartProps> = ({
  title,
  unit,
  series,
  height = 175,
  darkTheme = false,
  gs12Strict = false,
  windowSeconds = 120,
  yMinFixed,
  yMaxFixed,
  badgeText,
}) => {
  const width = 560;
  const effectiveHeight = gs12Strict ? Math.max(height, 230) : height;
  const padL = gs12Strict ? 78 : 64;
  const padR = 16;
  const padT = 14;
  const padB = gs12Strict ? 38 : 30;
  const plotW = width - padL - padR;
  const plotH = effectiveHeight - padT - padB;

  const { filteredSeries, minT, maxT, minY, maxY, yTicks, xTicks } = useMemo(() => {
    let latestT = 0;
    for (const s of series) {
      if (s.data.length > 0) {
        const last = s.data[s.data.length - 1].t;
        if (last > latestT) latestT = last;
      }
    }

    const cutoff = windowSeconds ? Math.max(0, latestT - windowSeconds) : 0;
    const fSeries = series.map((s) => ({
      ...s,
      data: windowSeconds ? s.data.filter((d) => d.t >= cutoff) : s.data,
    }));

    let mnT = Infinity;
    let mxT = -Infinity;
    let mnY = Infinity;
    let mxY = -Infinity;

    for (const s of fSeries) {
      for (const pt of s.data) {
        if (pt.t < mnT) mnT = pt.t;
        if (pt.t > mxT) mxT = pt.t;
        if (pt.v < mnY) mnY = pt.v;
        if (pt.v > mxY) mxY = pt.v;
      }
    }

    if (!Number.isFinite(mnT)) {
      mnT = 0;
      mxT = 60;
    }
    if (mxT - mnT < 5) {
      mxT = mnT + 5;
    }

    if (!Number.isFinite(mnY)) {
      mnY = 0;
      mxY = 10;
    }
    if (yMinFixed !== undefined) mnY = Math.min(mnY, yMinFixed);
    if (yMaxFixed !== undefined) mxY = Math.max(mxY, yMaxFixed);

    const rangeY = mxY - mnY;
    if (rangeY < 0.5) {
      const mid = (mxY + mnY) / 2;
      mnY = yMinFixed !== undefined ? Math.max(yMinFixed, mid - 1) : mid - 1;
      mxY = mid + 1;
    } else {
      mnY =
        yMinFixed !== undefined
          ? Math.max(yMinFixed, mnY - rangeY * 0.06)
          : mnY - rangeY * 0.08;
      mxY += rangeY * 0.1;
    }

    const yTickCount = 3;
    const yt: number[] = [];
    for (let i = 0; i <= yTickCount; i++) {
      yt.push(mnY + ((mxY - mnY) * i) / yTickCount);
    }

    const xTickCount = 4;
    const xt: number[] = [];
    for (let i = 0; i <= xTickCount; i++) {
      xt.push(mnT + ((mxT - mnT) * i) / xTickCount);
    }

    return {
      filteredSeries: fSeries,
      minT: mnT,
      maxT: mxT,
      minY: mnY,
      maxY: mxY,
      yTicks: yt,
      xTicks: xt,
    };
  }, [series, windowSeconds, yMinFixed, yMaxFixed]);

  const toX = (t: number) => padL + ((t - minT) / (maxT - minT)) * plotW;
  const toY = (v: number) => padT + plotH - ((v - minY) / (maxY - minY)) * plotH;

  const axisColor = darkTheme ? '#CBD5E1' : '#000000';
  const gridColor = darkTheme ? '#334155' : gs12Strict ? '#94A3B8' : '#CBD5E1';
  const labelColor = darkTheme ? '#F8FAFC' : '#000000';
  const tickFontSize = gs12Strict ? 19 : 16;
  const axisWidth = gs12Strict ? 3.4 : 2.8;
  const traceWidth = gs12Strict ? 4.2 : 3.2;

  return (
    <div className="gs-panel p-2 flex flex-col h-full min-h-0 overflow-hidden">
      {/* Compact Diganta Top Bar + HUD Overlay Pill */}
      <div className="flex items-center justify-between gap-1.5 pb-1 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="text-[14px] font-extrabold tracking-tight text-[var(--gs-ink)] truncate">
            {title}
          </h3>
          {badgeText && (
            <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded bg-[var(--gs-surface-alt)] border border-[var(--gs-border)] text-[var(--gs-ink-muted)] shrink-0">
              {badgeText}
            </span>
          )}
        </div>

        <div className="diganta-hud !py-0.5 !px-2 flex items-center gap-2 font-mono-num shrink-0">
          {series.map((s) => {
            const latest = s.data.length > 0 ? s.data[s.data.length - 1].v : null;
            const dec = s.decimals ?? 1;
            return (
              <span key={s.label} className="inline-flex items-center gap-1">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                {series.length > 1 && (
                  <span className="text-[12px] font-bold opacity-80">{s.label}:</span>
                )}
                <span className="text-[14px] font-extrabold">
                  {latest !== null ? latest.toFixed(dec) : '—'}
                </span>
                <span className="text-[11px] font-bold opacity-75">
                  {s.unit ?? unit}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Flexible SVG Plot filling exact cell height */}
      <div className="flex-1 min-h-0 w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${effectiveHeight}`}
          preserveAspectRatio={gs12Strict ? 'xMidYMid meet' : 'none'}
          className="w-full h-full block select-none"
          role="img"
          aria-label={`${title} real-time plot`}
        >
          {yTicks.map((val, idx) => {
            const y = toY(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={gridColor}
                  strokeWidth={idx === 0 ? 2 : 1.2}
                  strokeDasharray={idx === 0 ? undefined : '4 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 6}
                  textAnchor="end"
                  fill={labelColor}
                  fontSize={tickFontSize}
                  fontWeight="800"
                  className="font-mono-num"
                >
                  {maxY - minY >= 40 ? Math.round(val).toString() : val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {xTicks.map((t, idx) => {
            const x = toX(t);
            return (
              <g key={idx}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke={gridColor}
                  strokeWidth={idx === 0 ? 2 : 1.1}
                  strokeDasharray={idx === 0 ? undefined : '4 4'}
                />
                <text
                  x={x}
                  y={effectiveHeight - 8}
                  textAnchor="middle"
                  fill={labelColor}
                  fontSize={tickFontSize}
                  fontWeight="800"
                  className="font-mono-num"
                >
                  {t.toFixed(0)}s
                </text>
              </g>
            );
          })}

          {/* Bold Primary Axes (GS12) */}
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={padT + plotH}
            stroke={axisColor}
            strokeWidth={axisWidth}
          />
          <line
            x1={padL}
            y1={padT + plotH}
            x2={width - padR}
            y2={padT + plotH}
            stroke={axisColor}
            strokeWidth={axisWidth}
          />

          {/* Bold Plot Traces (GS12) */}
          {filteredSeries.map((s) => {
            if (s.data.length === 0) return null;
            const pathD = s.data
              .map(
                (pt, i) =>
                  `${i === 0 ? 'M' : 'L'}${toX(pt.t).toFixed(1)},${toY(pt.v).toFixed(1)}`
              )
              .join(' ');

            const lastPt = s.data[s.data.length - 1];
            const firstPt = s.data[0];

            return (
              <g key={s.label}>
                {filteredSeries.length === 1 && s.data.length > 1 && (
                  <path
                    d={`${pathD} L${toX(lastPt.t).toFixed(1)},${(padT + plotH).toFixed(1)} L${toX(firstPt.t).toFixed(1)},${(padT + plotH).toFixed(1)} Z`}
                    fill={s.color}
                    fillOpacity={darkTheme ? 0.16 : 0.09}
                  />
                )}
                <path
                  d={pathD}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={traceWidth}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                <circle
                  cx={toX(lastPt.t)}
                  cy={toY(lastPt.v)}
                  r={gs12Strict ? 5.5 : 4.5}
                  fill={s.color}
                  stroke={darkTheme ? '#0B1120' : '#FFFFFF'}
                  strokeWidth="2"
                />
              </g>
            );
          })}

          {filteredSeries.every((s) => s.data.length === 0) && (
            <text
              x={padL + plotW / 2}
              y={padT + plotH / 2}
              textAnchor="middle"
              fill={axisColor}
              fontSize={tickFontSize}
              fontWeight="800"
              opacity="0.65"
            >
              Awaiting Telemetry...
            </text>
          )}
        </svg>
      </div>
    </div>
  );
};
