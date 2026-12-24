import React, { useMemo } from 'react';
import { ContainerTelemetry, PocketQubeTelemetry } from '../../types/telemetry';
import { TelemetryChart } from '../charts/TelemetryChart';
import { GpsTrackChart } from '../charts/GpsTrackChart';
import { AttitudeVisualizer } from '../charts/AttitudeVisualizer';

interface CockpitAnalyticsGridProps {
  containerPackets: ContainerTelemetry[];
  pqPackets: PocketQubeTelemetry[];
  darkTheme: boolean;
  gs12Strict: boolean;
  windowSeconds: number | null;
  emaSmoothing: boolean;
  focusNode: 'ALL' | 'CONTAINER' | 'POCKETQUBE';
}

function applyEma(
  pts: { t: number; v: number }[],
  enabled: boolean
): { t: number; v: number }[] {
  if (!enabled || pts.length === 0) return pts;
  let prev = pts[0].v;
  return pts.map((pt, i) => {
    prev = i === 0 ? pt.v : prev + 0.3 * (pt.v - prev);
    return { t: pt.t, v: prev };
  });
}

export const CockpitAnalyticsGrid: React.FC<CockpitAnalyticsGridProps> = ({
  containerPackets,
  pqPackets,
  darkTheme,
  gs12Strict,
  windowSeconds,
  emaSmoothing,
  focusNode,
}) => {
  const latestP = pqPackets.length > 0 ? pqPackets[pqPackets.length - 1] : null;

  const pqTimeOffset = useMemo(() => {
    if (containerPackets.length > 0 && pqPackets.length > 0) {
      return Math.max(
        0,
        (pqPackets[0]._receivedAt - containerPackets[0]._receivedAt) / 1000
      );
    }
    return 0;
  }, [containerPackets, pqPackets]);

  const cAlt = useMemo(
    () => applyEma(containerPackets.map((p) => ({ t: p.MISSION_TIME, v: p.ALTITUDE })), emaSmoothing),
    [containerPackets, emaSmoothing]
  );
  const pAltAligned = useMemo(
    () =>
      applyEma(
        pqPackets.map((p) => ({
          t: Number((pqTimeOffset + p.MISSION_TIME).toFixed(2)),
          v: p.ALTITUDE,
        })),
        emaSmoothing
      ),
    [pqPackets, pqTimeOffset, emaSmoothing]
  );
  const pAltRaw = useMemo(
    () => applyEma(pqPackets.map((p) => ({ t: p.MISSION_TIME, v: p.ALTITUDE })), emaSmoothing),
    [pqPackets, emaSmoothing]
  );
  const pGnssAltAgl = useMemo(() => {
    if (pqPackets.length === 0) return [];
    const offset = pqPackets[0].GNSS_ALTITUDE - pqPackets[0].ALTITUDE;
    return applyEma(
      pqPackets.map((p) => ({
        t: p.MISSION_TIME,
        v: Number((p.GNSS_ALTITUDE - offset).toFixed(1)),
      })),
      emaSmoothing
    );
  }, [pqPackets, emaSmoothing]);

  const cTemp = useMemo(
    () => applyEma(containerPackets.map((p) => ({ t: p.MISSION_TIME, v: p.TEMPERATURE })), emaSmoothing),
    [containerPackets, emaSmoothing]
  );
  const pTempAligned = useMemo(
    () =>
      applyEma(
        pqPackets.map((p) => ({
          t: Number((pqTimeOffset + p.MISSION_TIME).toFixed(2)),
          v: p.TEMPERATURE,
        })),
        emaSmoothing
      ),
    [pqPackets, pqTimeOffset, emaSmoothing]
  );
  const pTempRaw = useMemo(
    () => applyEma(pqPackets.map((p) => ({ t: p.MISSION_TIME, v: p.TEMPERATURE })), emaSmoothing),
    [pqPackets, emaSmoothing]
  );

  const cCurr = useMemo(
    () => applyEma(containerPackets.map((p) => ({ t: p.MISSION_TIME, v: p.BATT_I })), emaSmoothing),
    [containerPackets, emaSmoothing]
  );
  const pCurrAligned = useMemo(
    () =>
      applyEma(
        pqPackets.map((p) => ({
          t: Number((pqTimeOffset + p.MISSION_TIME).toFixed(2)),
          v: p.CURRENT,
        })),
        emaSmoothing
      ),
    [pqPackets, pqTimeOffset, emaSmoothing]
  );
  const pCurrRaw = useMemo(
    () => applyEma(pqPackets.map((p) => ({ t: p.MISSION_TIME, v: p.CURRENT })), emaSmoothing),
    [pqPackets, emaSmoothing]
  );

  const pVolt = useMemo(
    () => applyEma(pqPackets.map((p) => ({ t: p.MISSION_TIME, v: p.VOLTAGE })), emaSmoothing),
    [pqPackets, emaSmoothing]
  );
  const cVolt = useMemo(
    () => applyEma(containerPackets.map((p) => ({ t: p.MISSION_TIME, v: p.BATT_V })), emaSmoothing),
    [containerPackets, emaSmoothing]
  );
  const pSol1 = useMemo(
    () => applyEma(pqPackets.map((p) => ({ t: p.MISSION_TIME, v: p.SOLAR_1 })), emaSmoothing),
    [pqPackets, emaSmoothing]
  );
  const pSol2 = useMemo(
    () => applyEma(pqPackets.map((p) => ({ t: p.MISSION_TIME, v: p.SOLAR_2 })), emaSmoothing),
    [pqPackets, emaSmoothing]
  );
  const pRoll = useMemo(
    () => applyEma(pqPackets.map((p) => ({ t: p.MISSION_TIME, v: p._roll })), emaSmoothing),
    [pqPackets, emaSmoothing]
  );
  const pPitch = useMemo(
    () => applyEma(pqPackets.map((p) => ({ t: p.MISSION_TIME, v: p._pitch })), emaSmoothing),
    [pqPackets, emaSmoothing]
  );
  const pYaw = useMemo(
    () => applyEma(pqPackets.map((p) => ({ t: p.MISSION_TIME, v: p._yaw })), emaSmoothing),
    [pqPackets, emaSmoothing]
  );

  if (focusNode === 'CONTAINER') {
    return (
      <div
        className={`flex-1 min-w-0 grid grid-cols-1 md:grid-cols-2 gap-2 min-h-0 ${
          gs12Strict ? '' : 'xl:h-full xl:grid-rows-2'
        }`}
      >
        <TelemetryChart
          title="Container Altitude"
          unit="m"
          badgeText="GS2"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[{ label: 'Alt', color: '#1D4ED8', data: cAlt, decimals: 1 }]}
        />
        <TelemetryChart
          title="Container Temperature"
          unit="°C"
          badgeText="GS2"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          series={[{ label: 'Temp', color: '#DC2626', data: cTemp, decimals: 1 }]}
        />
        <TelemetryChart
          title="Container Battery Current"
          unit="mA"
          badgeText="GS2"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[{ label: 'Curr', color: '#047857', data: cCurr, decimals: 0 }]}
        />
        <TelemetryChart
          title="Container Battery Voltage"
          unit="V"
          badgeText="CTR21"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          series={[{ label: 'Volt', color: '#7C3AED', data: cVolt, decimals: 2 }]}
        />
      </div>
    );
  }

  if (focusNode === 'POCKETQUBE') {
    return (
      <div
        className={`flex-1 min-w-0 grid grid-cols-1 gap-2 min-h-0 ${
          gs12Strict ? 'lg:grid-cols-2' : 'md:grid-cols-3 xl:h-full xl:grid-rows-3'
        }`}
      >
        <TelemetryChart
          title="PQ Altitude (Baro + GNSS)"
          unit="m"
          badgeText="GS4"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[
            { label: 'Baro', color: '#1D4ED8', data: pAltRaw, decimals: 1 },
            { label: 'GNSS', color: '#0D9488', data: pGnssAltAgl, decimals: 1 },
          ]}
        />
        <TelemetryChart
          title="PQ Temperature"
          unit="°C"
          badgeText="GS4"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          series={[{ label: 'Temp', color: '#DC2626', data: pTempRaw, decimals: 1 }]}
        />
        <TelemetryChart
          title="Solar Panel Voltages"
          unit="V"
          badgeText="GS4"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[
            { label: 'S1', color: '#D97706', data: pSol1, decimals: 2 },
            { label: 'S2', color: '#059669', data: pSol2, decimals: 2 },
          ]}
        />
        <TelemetryChart
          title="PQ Battery Voltage"
          unit="V"
          badgeText="GS4"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          series={[{ label: 'Volt', color: '#047857', data: pVolt, decimals: 2 }]}
        />
        <TelemetryChart
          title="PQ Battery Current"
          unit="mA"
          badgeText="GS4"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[{ label: 'Curr', color: '#7C3AED', data: pCurrRaw, decimals: 0 }]}
        />
        <TelemetryChart
          title="Orientation (3-Axis)"
          unit="°"
          badgeText="GS4"
          darkTheme={darkTheme}
          gs12Strict={gs12Strict}
          windowSeconds={windowSeconds}
          series={[
            { label: 'R', color: '#DC2626', data: pRoll, decimals: 1 },
            { label: 'P', color: '#059669', data: pPitch, decimals: 1 },
            { label: 'Y', color: '#1D4ED8', data: pYaw, decimals: 1 },
          ]}
        />
        <GpsTrackChart packets={pqPackets} darkTheme={darkTheme} />
        <AttitudeVisualizer
          roll={latestP?._roll ?? 0}
          pitch={latestP?._pitch ?? 0}
          yaw={latestP?._yaw ?? 0}
          stabilization={latestP?.IMAGE_STABILIZATION ?? '—'}
          darkTheme={darkTheme}
        />
        <div className="gs-panel p-2 flex flex-col justify-between min-h-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--gs-border)] pb-1">
            <h3 className="text-[14px] font-extrabold text-[var(--gs-ink)]">IMU & Mag (PQ)</h3>
            <span className="diganta-hud !py-0.5 !px-2 font-mono-num text-[12px]">
              {latestP?.SCIENCE_EXP || 'NO SCI'}
            </span>
          </div>
          <div className="gs-panel-alt px-2 py-1">
            <div className="text-[11px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">Gyro (deg/s)</div>
            <div className="font-mono-num text-[14px] font-extrabold flex justify-between">
              <span>X:{latestP ? latestP.ROT_RATE_X.toFixed(1) : '—'}</span>
              <span>Y:{latestP ? latestP.ROT_RATE_Y.toFixed(1) : '—'}</span>
              <span>Z:{latestP ? latestP.ROT_RATE_Z.toFixed(1) : '—'}</span>
            </div>
          </div>
          <div className="gs-panel-alt px-2 py-1">
            <div className="text-[11px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">Accel (m/s²)</div>
            <div className="font-mono-num text-[14px] font-extrabold flex justify-between">
              <span>X:{latestP ? latestP.ACCEL_X.toFixed(2) : '—'}</span>
              <span>Y:{latestP ? latestP.ACCEL_Y.toFixed(2) : '—'}</span>
              <span>Z:{latestP ? latestP.ACCEL_Z.toFixed(2) : '—'}</span>
            </div>
          </div>
          <div className="gs-panel-alt px-2 py-1">
            <div className="text-[11px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">Mag (mG)</div>
            <div className="font-mono-num text-[14px] font-extrabold flex justify-between">
              <span>X:{latestP ? Math.round(latestP.MAG_X) : '—'}</span>
              <span>Y:{latestP ? Math.round(latestP.MAG_Y) : '—'}</span>
              <span>Z:{latestP ? Math.round(latestP.MAG_Z) : '—'}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Default ALL Mode: Exact 3×3 single-screen Diganta grid covering ALL GS2–GS5 plots
  return (
    <div
      className={`flex-1 min-w-0 grid grid-cols-1 gap-2 min-h-0 ${
        gs12Strict ? 'lg:grid-cols-2' : 'md:grid-cols-3 xl:h-full xl:grid-rows-3'
      }`}
    >
      <TelemetryChart
        title="Altitude (C + P)"
        unit="m"
        badgeText="GS2/4"
        darkTheme={darkTheme}
        gs12Strict={gs12Strict}
        windowSeconds={windowSeconds}
        yMinFixed={0}
        series={[
          { label: 'C', color: '#1D4ED8', data: cAlt, decimals: 1 },
          { label: 'P', color: '#059669', data: pAltAligned, decimals: 1 },
        ]}
      />
      <TelemetryChart
        title="Temperature (C + P)"
        unit="°C"
        badgeText="GS2/4"
        darkTheme={darkTheme}
        gs12Strict={gs12Strict}
        windowSeconds={windowSeconds}
        series={[
          { label: 'C', color: '#DC2626', data: cTemp, decimals: 1 },
          { label: 'P', color: '#D97706', data: pTempAligned, decimals: 1 },
        ]}
      />
      <TelemetryChart
        title="Battery Current (C + P)"
        unit="mA"
        badgeText="GS2/4"
        darkTheme={darkTheme}
        gs12Strict={gs12Strict}
        windowSeconds={windowSeconds}
        yMinFixed={0}
        series={[
          { label: 'C', color: '#047857', data: cCurr, decimals: 0 },
          { label: 'P', color: '#7C3AED', data: pCurrAligned, decimals: 0 },
        ]}
      />

      <TelemetryChart
        title="PQ Battery Voltage"
        unit="V"
        badgeText="GS4"
        darkTheme={darkTheme}
        gs12Strict={gs12Strict}
        windowSeconds={windowSeconds}
        series={[{ label: 'V', color: '#047857', data: pVolt, decimals: 2 }]}
      />
      <TelemetryChart
        title="Solar Panel Voltages"
        unit="V"
        badgeText="GS4"
        darkTheme={darkTheme}
        gs12Strict={gs12Strict}
        windowSeconds={windowSeconds}
        yMinFixed={0}
        series={[
          { label: 'S1', color: '#D97706', data: pSol1, decimals: 2 },
          { label: 'S2', color: '#059669', data: pSol2, decimals: 2 },
        ]}
      />
      <TelemetryChart
        title="Orientation (3-Axis)"
        unit="°"
        badgeText="GS4"
        darkTheme={darkTheme}
        gs12Strict={gs12Strict}
        windowSeconds={windowSeconds}
        series={[
          { label: 'R', color: '#DC2626', data: pRoll, decimals: 1 },
          { label: 'P', color: '#059669', data: pPitch, decimals: 1 },
          { label: 'Y', color: '#1D4ED8', data: pYaw, decimals: 1 },
        ]}
      />

      <GpsTrackChart packets={pqPackets} darkTheme={darkTheme} />
      <AttitudeVisualizer
        roll={latestP?._roll ?? 0}
        pitch={latestP?._pitch ?? 0}
        yaw={latestP?._yaw ?? 0}
        stabilization={latestP?.IMAGE_STABILIZATION ?? '—'}
        darkTheme={darkTheme}
      />
      <div className="gs-panel p-2 flex flex-col justify-between min-h-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--gs-border)] pb-1">
          <h3 className="text-[14px] font-extrabold text-[var(--gs-ink)]">IMU & Mag (PQ)</h3>
          <span className="diganta-hud !py-0.5 !px-2 font-mono-num text-[12px]">
            {latestP?.SCIENCE_EXP || 'NO SCI'}
          </span>
        </div>
        <div className="gs-panel-alt px-2 py-1">
          <div className="text-[11px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">Gyro (deg/s)</div>
          <div className="font-mono-num text-[14px] font-extrabold flex justify-between">
            <span>X:{latestP ? latestP.ROT_RATE_X.toFixed(1) : '—'}</span>
            <span>Y:{latestP ? latestP.ROT_RATE_Y.toFixed(1) : '—'}</span>
            <span>Z:{latestP ? latestP.ROT_RATE_Z.toFixed(1) : '—'}</span>
          </div>
        </div>
        <div className="gs-panel-alt px-2 py-1">
          <div className="text-[11px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">Accel (m/s²)</div>
          <div className="font-mono-num text-[14px] font-extrabold flex justify-between">
            <span>X:{latestP ? latestP.ACCEL_X.toFixed(2) : '—'}</span>
            <span>Y:{latestP ? latestP.ACCEL_Y.toFixed(2) : '—'}</span>
            <span>Z:{latestP ? latestP.ACCEL_Z.toFixed(2) : '—'}</span>
          </div>
        </div>
        <div className="gs-panel-alt px-2 py-1">
          <div className="text-[11px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">Mag (mG)</div>
          <div className="font-mono-num text-[14px] font-extrabold flex justify-between">
            <span>X:{latestP ? Math.round(latestP.MAG_X) : '—'}</span>
            <span>Y:{latestP ? Math.round(latestP.MAG_Y) : '—'}</span>
            <span>Z:{latestP ? Math.round(latestP.MAG_Z) : '—'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
