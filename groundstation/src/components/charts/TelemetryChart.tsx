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
  windowSeconds?: number | null; // null = full flight
  yMinFixed?: number;
  yMaxFixed?: number;
  badgeText?: string;
}

export const TelemetryChart: React.FC<TelemetryChartProps> = ({
  title,
  unit,
  series,
  height = 205,
  darkTheme = false,
  windowSeconds = 120,
  yMinFixed,
  yMaxFixed,
  badgeText,
}) => {
  const width = 560;
  const padL = 62;
  const padR = 18;
  const padT = 16;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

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
      mnY = yMinFixed !== undefined ? Math.max(yMinFixed, mnY - rangeY * 0.06) : mnY - rangeY * 0.08;
      mxY += rangeY * 0.1;
    }

    const yTickCount = 4;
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

  const axisColor = darkTheme ? '#94A3B8' : '#1E293B';
  const gridColor = darkTheme ? '#334155' : '#CBD5E1';
  const labelColor = darkTheme ? '#E2E8F0' : '#0F172A';

  return (
    <div className="gs-panel p-3.5 flex flex-col gap-2">
      {/* Header Row: Title + Live Value(s) */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-[16px] font-extrabold tracking-tight text-[var(--gs-ink)]">
            {title}
          </h3>
          {badgeText && (
            <span className="text-[12px] font-bold px-2 py-0.5 rounded bg-[var(--gs-surface-alt)] border border-[var(--gs-border)] text-[var(--gs-ink-muted)]">
              {badgeText}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {series.map((s) => {
            const latest = s.data.length > 0 ? s.data[s.data.length - 1].v : null;
            const dec = s.decimals ?? 1;
            return (
              <div key={s.label} className="flex items-center gap-1.5">
                <span
                  className="inline-block w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                {series.length > 1 && (
                  <span className="text-[13px] font-bold text-[var(--gs-ink-muted)]">
                    {s.label}:
                  </span>
                )}
                <span className="font-mono-num text-[19px] font-extrabold text-[var(--gs-ink)] leading-none">
                  {latest !== null ? latest.toFixed(dec) : '—'}
                </span>
                <span className="text-[13px] font-bold text-[var(--gs-ink-subtle)]">
                  {s.unit ?? unit}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* SVG Plot Area */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`${title} real-time plot`}
        >
          {/* Horizontal gridlines & Y ticks */}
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
                  strokeWidth={idx === 0 ? 1.8 : 1.1}
                  strokeDasharray={idx === 0 ? undefined : '4 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 4.5}
                  textAnchor="end"
                  fill={labelColor}
                  fontSize="13"
                  fontWeight="700"
                  className="font-mono-num"
                >
                  {maxY - minY >= 40 ? Math.round(val).toString() : val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Vertical gridlines & X ticks */}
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
                  strokeWidth={idx === 0 ? 1.8 : 1}
                  strokeDasharray={idx === 0 ? undefined : '4 4'}
                />
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  fill={labelColor}
                  fontSize="13"
                  fontWeight="700"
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
            strokeWidth="2.4"
          />
          <line
            x1={padL}
            y1={padT + plotH}
            x2={width - padR}
            y2={padT + plotH}
            stroke={axisColor}
            strokeWidth="2.4"
          />

          {/* Plot Traces */}
          {filteredSeries.map((s) => {
            if (s.data.length === 0) return null;
            const pathD = s.data
              .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.t).toFixed(1)},${toY(pt.v).toFixed(1)}`)
              .join(' ');

            const lastPt = s.data[s.data.length - 1];
            const firstPt = s.data[0];

            return (
              <g key={s.label}>
                {/* Subtle area fill for single-series charts */}
                {filteredSeries.length === 1 && s.data.length > 1 && (
                  <path
                    d={`${pathD} L${toX(lastPt.t).toFixed(1)},${(padT + plotH).toFixed(1)} L${toX(firstPt.t).toFixed(1)},${(padT + plotH).toFixed(1)} Z`}
                    fill={s.color}
                    fillOpacity={darkTheme ? 0.16 : 0.1}
                  />
                )}
                {/* Bold GS12 trace */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {/* Live endpoint marker */}
                <circle
                  cx={toX(lastPt.t)}
                  cy={toY(lastPt.v)}
                  r="4.5"
                  fill={s.color}
                  stroke={darkTheme ? '#0B1120' : '#FFFFFF'}
                  strokeWidth="2"
                />
              </g>
            );
          })}

          {/* Empty state overlay */}
          {filteredSeries.every((s) => s.data.length === 0) && (
            <text
              x={padL + plotW / 2}
              y={padT + plotH / 2}
              textAnchor="middle"
              fill={axisColor}
              fontSize="14"
              fontWeight="700"
              opacity="0.65"
            >
              Awaiting Telemetry Stream...
            </text>
          )}
        </svg>
      </div>
    </div>
  );
};
