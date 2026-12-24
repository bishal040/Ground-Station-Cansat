import React, { useMemo } from 'react';
import { PocketQubeTelemetry } from '../../types/telemetry';

interface GpsTrackChartProps {
  packets: PocketQubeTelemetry[];
  darkTheme?: boolean;
}

export const GpsTrackChart: React.FC<GpsTrackChartProps> = ({
  packets,
  darkTheme = false,
}) => {
  const latest = packets.length > 0 ? packets[packets.length - 1] : null;
  const origin = packets.length > 0 ? packets[0] : null;

  const { points, maxRangeM, currentDistM } = useMemo(() => {
    if (!origin || packets.length === 0) {
      return { points: [], maxRangeM: 100, currentDistM: 0 };
    }
    const latRad = (origin.GNSS_LATITUDE * Math.PI) / 180;
    const mPerDegLat = 111132.95;
    const mPerDegLon = 111320 * Math.cos(latRad);

    let maxR = 40;
    const pts = packets.map((p) => {
      const dx = (p.GNSS_LONGITUDE - origin.GNSS_LONGITUDE) * mPerDegLon; // East (+)
      const dy = (p.GNSS_LATITUDE - origin.GNSS_LATITUDE) * mPerDegLat; // North (+)
      const r = Math.hypot(dx, dy);
      if (r > maxR) maxR = r;
      return { x: dx, y: dy, alt: p.ALTITUDE };
    });

    const last = pts[pts.length - 1];
    return {
      points: pts,
      maxRangeM: Math.ceil((maxR * 1.25) / 25) * 25,
      currentDistM: Math.hypot(last.x, last.y),
    };
  }, [packets, origin]);

  const size = 250;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 98;

  const toPx = (x: number, y: number) => ({
    px: cx + (x / maxRangeM) * radius,
    py: cy - (y / maxRangeM) * radius,
  });

  const ringColor = darkTheme ? '#334155' : '#CBD5E1';
  const axisColor = darkTheme ? '#94A3B8' : '#334155';
  const textColor = darkTheme ? '#E2E8F0' : '#0F172A';

  const pathD = points
    .map((pt, i) => {
      const { px, py } = toPx(pt.x, pt.y);
      return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');

  const lastPx =
    points.length > 0 ? toPx(points[points.length - 1].x, points[points.length - 1].y) : null;

  return (
    <div className="gs-panel p-2 flex flex-col h-full min-h-0 overflow-hidden gap-1">
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        <h3 className="text-[14px] font-extrabold tracking-tight text-[var(--gs-ink)] truncate">
          GPS Ground Track
        </h3>
        <span className="diganta-hud !py-0.5 !px-2 font-mono-num text-[12px] font-extrabold shrink-0">
          SATS:{latest ? latest.GNSS_SATS : '—'} · Δ{currentDistM.toFixed(0)}m
        </span>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_135px] gap-2 items-center">
        <div className="h-full min-h-0 flex items-center justify-center">
          <svg viewBox={`0 0 ${size} ${size}`} className="max-h-full max-w-full w-auto h-full block">
          {/* Concentric Range Rings */}
          {[0.33, 0.66, 1].map((frac, i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={radius * frac}
              fill="none"
              stroke={ringColor}
              strokeWidth={i === 2 ? 2 : 1.2}
              strokeDasharray={i === 2 ? undefined : '4 4'}
            />
          ))}

          {/* Crosshair N-S / E-W */}
          <line x1={cx} y1={cy - radius} x2={cx} y2={cy + radius} stroke={axisColor} strokeWidth="1.4" />
          <line x1={cx - radius} y1={cy} x2={cx + radius} y2={cy} stroke={axisColor} strokeWidth="1.4" />

          {/* Cardinal Labels */}
          <text x={cx} y={18} textAnchor="middle" fill="#DC2626" fontSize="14" fontWeight="800">
            N
          </text>
          <text x={cx} y={size - 7} textAnchor="middle" fill={textColor} fontSize="13" fontWeight="800">
            S
          </text>
          <text x={size - 12} y={cy + 5} textAnchor="middle" fill={textColor} fontSize="13" fontWeight="800">
            E
          </text>
          <text x={12} y={cy + 5} textAnchor="middle" fill={textColor} fontSize="13" fontWeight="800">
            W
          </text>

          {/* Scale Label */}
          <text
            x={cx + radius - 4}
            y={cy - 6}
            textAnchor="end"
            fill={axisColor}
            fontSize="11"
            fontWeight="700"
            className="font-mono-num"
          >
            {maxRangeM}m
          </text>

          {/* Release Origin Marker */}
          <rect x={cx - 4} y={cy - 4} width={8} height={8} fill="#0F172A" stroke="#FFFFFF" strokeWidth="1.5" />

          {/* Trajectory Line */}
          {points.length > 1 && (
            <path
              d={pathD}
              fill="none"
              stroke="#1D4ED8"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Live Position */}
          {lastPx && (
            <g>
              <circle cx={lastPx.px} cy={lastPx.py} r="8" fill="#DC2626" fillOpacity="0.22" />
              <circle
                cx={lastPx.px}
                cy={lastPx.py}
                r="5"
                fill="#DC2626"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
        </div>

        {/* Compact Numeric GNSS Readout Stack */}
        <div className="flex flex-col gap-1 min-w-0">
          <div className="gs-panel-alt px-2 py-1">
            <div className="text-[10px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">Latitude</div>
            <div className="font-mono-num text-[13px] font-extrabold text-[var(--gs-ink)] truncate">
              {latest ? `${latest.GNSS_LATITUDE.toFixed(5)}°` : '—'}
            </div>
          </div>
          <div className="gs-panel-alt px-2 py-1">
            <div className="text-[10px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">Longitude</div>
            <div className="font-mono-num text-[13px] font-extrabold text-[var(--gs-ink)] truncate">
              {latest ? `${latest.GNSS_LONGITUDE.toFixed(5)}°` : '—'}
            </div>
          </div>
          <div className="gs-panel-alt px-2 py-1">
            <div className="text-[10px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">GNSS Alt</div>
            <div className="font-mono-num text-[13px] font-extrabold text-[var(--gs-ink)]">
              {latest ? `${latest.GNSS_ALTITUDE.toFixed(1)} m` : '—'}
            </div>
          </div>
          <div className="gs-panel-alt px-2 py-1">
            <div className="text-[10px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">GNSS UTC</div>
            <div className="font-mono-num text-[13px] font-extrabold text-[var(--gs-ink)]">
              {latest ? latest.GNSS_TIME : '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
