import React from 'react';

interface AttitudeVisualizerProps {
  roll: number; // +X East
  pitch: number; // +Y South
  yaw: number; // +Z Nadir (0° = Camera due North -Y)
  stabilization?: string;
  darkTheme?: boolean;
}

/**
 * Projects a 3D point (x, y, z) rotated by roll, pitch, yaw onto a 2D SVG canvas.
 */
function rotate3D(
  x: number,
  y: number,
  z: number,
  rollDeg: number,
  pitchDeg: number,
  yawDeg: number
): [number, number, number] {
  const r = (rollDeg * Math.PI) / 180;
  const p = (pitchDeg * Math.PI) / 180;
  const yw = (yawDeg * Math.PI) / 180;

  // Yaw around Z
  const x1 = x * Math.cos(yw) - y * Math.sin(yw);
  const y1 = x * Math.sin(yw) + y * Math.cos(yw);
  const z1 = z;

  // Pitch around Y
  const x2 = x1 * Math.cos(p) + z1 * Math.sin(p);
  const y2 = y1;
  const z2 = -x1 * Math.sin(p) + z1 * Math.cos(p);

  // Roll around X
  const x3 = x2;
  const y3 = y2 * Math.cos(r) - z2 * Math.sin(r);
  const z3 = y2 * Math.sin(r) + z2 * Math.cos(r);

  return [x3, y3, z3];
}

function projectIso(x: number, y: number, z: number, cx: number, cy: number): [number, number] {
  // Clean isometric projection separating +X (right-down), +Y (left-down), +Z (straight down), -Y (up-right)
  const px = cx + x * 0.86 - y * 0.65;
  const py = cy + x * 0.28 + y * 0.36 + z * 0.88;
  return [px, py];
}

export const AttitudeVisualizer: React.FC<AttitudeVisualizerProps> = ({
  roll,
  pitch,
  yaw,
  stabilization = '—',
  darkTheme = false,
}) => {
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;

  // 1P PocketQube cube vertices
  const s = 34;
  const verts: [number, number, number][] = [
    [-s, -s, -s],
    [s, -s, -s],
    [s, s, -s],
    [-s, s, -s],
    [-s, -s, s],
    [s, -s, s],
    [s, s, s],
    [-s, s, s],
  ];

  const projected = verts.map(([x, y, z]) => {
    const [rx, ry, rz] = rotate3D(x, y, z, roll, pitch, yaw);
    return projectIso(rx, ry, rz, cx, cy);
  });

  const edges: [number, number][] = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  // Body axes endpoints
  const axisLen = 70;
  const xEnd = projectIso(...rotate3D(axisLen, 0, 0, roll, pitch, yaw), cx, cy);
  const yEnd = projectIso(...rotate3D(0, axisLen, 0, roll, pitch, yaw), cx, cy);
  const zEnd = projectIso(...rotate3D(0, 0, axisLen, roll, pitch, yaw), cx, cy);
  // Camera points due North (-Y)
  const camEnd = projectIso(...rotate3D(0, -axisLen * 1.15, 0, roll, pitch, yaw), cx, cy);

  const wireColor = darkTheme ? '#E2E8F0' : '#0F172A';
  const ringColor = darkTheme ? '#334155' : '#CBD5E1';

  return (
    <div className="gs-panel p-2 flex flex-col h-full min-h-0 overflow-hidden gap-1">
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        <h3 className="text-[14px] font-extrabold tracking-tight text-[var(--gs-ink)] truncate">
          3D Attitude & Camera
        </h3>
        <span className="diganta-hud !py-0.5 !px-2 font-mono-num text-[12px] font-extrabold text-[var(--gs-accent)] shrink-0">
          CAM -Y (N)
        </span>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_140px] gap-2 items-center">
        <div className="h-full min-h-0 flex items-center justify-center">
          <svg viewBox={`0 0 ${size} ${size}`} className="max-h-full max-w-full w-auto h-full block">
          {/* Reference Horizon Ring */}
          <ellipse
            cx={cx}
            cy={cy}
            rx={88}
            ry={54}
            fill="none"
            stroke={ringColor}
            strokeWidth="1.6"
            strokeDasharray="5 4"
          />

          {/* PocketQube Wireframe */}
          {edges.map(([a, b], idx) => (
            <line
              key={idx}
              x1={projected[a][0]}
              y1={projected[a][1]}
              x2={projected[b][0]}
              y2={projected[b][1]}
              stroke={wireColor}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          ))}

          {/* +X Roll (East) */}
          <line x1={cx} y1={cy} x2={xEnd[0]} y2={xEnd[1]} stroke="#DC2626" strokeWidth="2.8" />
          <text x={xEnd[0] + 4} y={xEnd[1]} fill="#DC2626" fontSize="12" fontWeight="800">
            +X(E)
          </text>

          {/* +Y Pitch (South) */}
          <line x1={cx} y1={cy} x2={yEnd[0]} y2={yEnd[1]} stroke="#059669" strokeWidth="2.8" />
          <text x={yEnd[0] + 4} y={yEnd[1]} fill="#059669" fontSize="12" fontWeight="800">
            +Y(S)
          </text>

          {/* +Z Yaw (Nadir / Earth) */}
          <line x1={cx} y1={cy} x2={zEnd[0]} y2={zEnd[1]} stroke="#7C3AED" strokeWidth="2.8" />
          <text x={zEnd[0] + 4} y={zEnd[1] + 4} fill="#7C3AED" fontSize="12" fontWeight="800">
            +Z(Nadir)
          </text>

          {/* Camera Pointer (-Y North) */}
          <line
            x1={cx}
            y1={cy}
            x2={camEnd[0]}
            y2={camEnd[1]}
            stroke="#1D4ED8"
            strokeWidth="3.4"
          />
          <circle cx={camEnd[0]} cy={camEnd[1]} r="5" fill="#1D4ED8" />
          <text x={camEnd[0] - 8} y={camEnd[1] - 8} fill="#1D4ED8" fontSize="12" fontWeight="800">
            CAM (-Y)
          </text>
        </svg>
        </div>

        <div className="flex flex-col gap-1.5 min-w-0">
          <div className="gs-panel-alt px-2 py-1 flex items-center justify-between">
            <span className="text-[12px] font-extrabold text-red-700 dark:text-red-400">R (+X)</span>
            <span className="font-mono-num text-[15px] font-extrabold">{roll.toFixed(1)}°</span>
          </div>
          <div className="gs-panel-alt px-2 py-1 flex items-center justify-between">
            <span className="text-[12px] font-extrabold text-emerald-700 dark:text-emerald-400">P (+Y)</span>
            <span className="font-mono-num text-[15px] font-extrabold">{pitch.toFixed(1)}°</span>
          </div>
          <div className="gs-panel-alt px-2 py-1 flex items-center justify-between">
            <span className="text-[12px] font-extrabold text-violet-700 dark:text-violet-400">Y (+Z)</span>
            <span className="font-mono-num text-[15px] font-extrabold">{yaw.toFixed(1)}°</span>
          </div>
          <div className="gs-panel-alt px-2 py-1 text-center">
            <div className="text-[10px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">
              Stabilization
            </div>
            <div className="font-mono-num text-[12px] font-extrabold text-[var(--gs-ink)] truncate" title={stabilization}>
              {stabilization}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
