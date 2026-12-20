import React, { useMemo } from 'react';
import { PocketQubeTelemetry } from '../../types/telemetry';
import { formatHexMech } from '../../services/csvExporter';
import { TelemetryChart } from '../charts/TelemetryChart';
import { GpsTrackChart } from '../charts/GpsTrackChart';
import { AttitudeVisualizer } from '../charts/AttitudeVisualizer';
import { TelemetryCard } from './TelemetryCard';
import { Cpu, Video, Sun, Compass } from 'lucide-react';

interface PocketQubeDashboardProps {
  packets: PocketQubeTelemetry[];
  rxRateHz: number;
  darkTheme: boolean;
  windowSeconds: number | null;
  emaSmoothing?: boolean;
}

function applyEma(pts: { t: number; v: number }[], enabled: boolean): { t: number; v: number }[] {
  if (!enabled || pts.length === 0) return pts;
  let prev = pts[0].v;
  return pts.map((pt, i) => {
    prev = i === 0 ? pt.v : prev + 0.3 * (pt.v - prev);
    return { t: pt.t, v: prev };
  });
}

export const PocketQubeDashboard: React.FC<PocketQubeDashboardProps> = ({
  packets,
  rxRateHz,
  darkTheme,
  windowSeconds,
  emaSmoothing = false,
}) => {
  const latest = packets.length > 0 ? packets[packets.length - 1] : null;

  const altSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p.ALTITUDE })), emaSmoothing),
    [packets, emaSmoothing]
  );
  // Align GNSS MSL altitude to local AGL using first packet offset for clean Baro vs GNSS overlay
  const gnssAltAglSeries = useMemo(() => {
    if (packets.length === 0) return [];
    const offset = packets[0].GNSS_ALTITUDE - packets[0].ALTITUDE;
    return applyEma(
      packets.map((p) => ({ t: p.MISSION_TIME, v: Number((p.GNSS_ALTITUDE - offset).toFixed(1)) })),
      emaSmoothing
    );
  }, [packets, emaSmoothing]);
  const tempSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p.TEMPERATURE })), emaSmoothing),
    [packets, emaSmoothing]
  );
  const voltSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p.VOLTAGE })), emaSmoothing),
    [packets, emaSmoothing]
  );
  const currSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p.CURRENT })), emaSmoothing),
    [packets, emaSmoothing]
  );
  const solar1Series = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p.SOLAR_1 })), emaSmoothing),
    [packets, emaSmoothing]
  );
  const solar2Series = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p.SOLAR_2 })), emaSmoothing),
    [packets, emaSmoothing]
  );
  const rollSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p._roll })), emaSmoothing),
    [packets, emaSmoothing]
  );
  const pitchSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p._pitch })), emaSmoothing),
    [packets, emaSmoothing]
  );
  const yawSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p._yaw })), emaSmoothing),
    [packets, emaSmoothing]
  );

  const bitSolar1 = latest ? (latest.MECH_STATE & 0x01) !== 0 : false;
  const bitSolar2 = latest ? (latest.MECH_STATE & 0x02) !== 0 : false;
  const bitBoom = latest ? (latest.MECH_STATE & 0x04) !== 0 : false;
  const bitCam = latest ? (latest.MECH_STATE & 0x08) !== 0 : false;

  const descentInSpec =
    latest && latest._descentRate >= 3 && latest._descentRate <= 5;

  const packetLoss =
    latest && latest.PACKET_COUNT > 0
      ? Math.max(0, ((latest.PACKET_COUNT - latest._gsRxCount) / latest.PACKET_COUNT) * 100)
      : 0;

  return (
    <div className="flex flex-col gap-4">
      {/* PocketQube Header */}
      <div className="gs-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              latest
                ? 'bg-[var(--gs-good-bg)] text-[var(--gs-good)]'
                : 'bg-[var(--gs-surface-alt)] text-[var(--gs-ink-subtle)]'
            }`}
          >
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[19px] font-extrabold tracking-tight text-[var(--gs-ink)]">
                PocketQube Telemetry ({latest?.ID ?? 'Stowed / Powered Off'})
              </h2>
              <span
                className={`text-[12px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                  !latest
                    ? 'bg-[var(--gs-surface-alt)] text-[var(--gs-ink-muted)] border-[var(--gs-border)]'
                    : latest.MODE === 'S'
                    ? 'bg-[var(--gs-warn-bg)] text-[var(--gs-warn)] border-amber-600/50'
                    : 'bg-[var(--gs-good-bg)] text-[var(--gs-good)] border-emerald-600/50'
                }`}
              >
                {!latest
                  ? 'OFF — POWERS ON AT 90% RELEASE'
                  : `ONLINE · 4 Hz · MODE ${latest.MODE}`}
              </span>
            </div>
            <p className="text-[13px] font-semibold text-[var(--gs-ink-muted)]">
              Solar Auto-Deploy: +5s (C6) · Target Descent: 3–5 m/s (C13) · Camera North (-Y)
            </p>
          </div>
        </div>

        {/* MECH_STATE Bit Indicators (PQ32) */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-num text-[14px] font-extrabold px-2.5 py-1 rounded bg-[var(--gs-surface-alt)] border border-[var(--gs-border)] text-[var(--gs-ink)]">
            MECH: {latest ? formatHexMech(latest.MECH_STATE) : '0x00'}
          </span>
          {[
            { label: 'SOLAR 1', active: bitSolar1, icon: Sun },
            { label: 'SOLAR 2', active: bitSolar2, icon: Sun },
            { label: 'BOOM', active: bitBoom, icon: Compass },
            { label: 'CAM REC', active: bitCam, icon: Video },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.label}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border-[1.5px] text-[13px] font-extrabold ${
                  m.active
                    ? 'bg-[var(--gs-good-bg)] text-[var(--gs-good)] border-emerald-600/60'
                    : 'bg-[var(--gs-surface-alt)] text-[var(--gs-ink-subtle)] border-[var(--gs-border)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </div>
            );
          })}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <TelemetryCard
          label="Mission Time"
          value={latest ? latest.MISSION_TIME.toFixed(2) : '—'}
          unit="s"
          subtext={`Rate: ${rxRateHz.toFixed(1)} Hz`}
        />
        <TelemetryCard
          label="Packets (TX / RX)"
          value={latest ? `${latest.PACKET_COUNT} / ${latest._gsRxCount}` : '0 / 0'}
          subtext={`GS11 Loss: ${packetLoss.toFixed(1)}%`}
          tone={packetLoss > 5 ? 'warn' : 'default'}
        />
        <TelemetryCard
          label="Pressure"
          value={latest ? Math.round(latest.PRESSURE).toLocaleString() : '—'}
          unit="Pa"
          subtext={`Alt: ${latest ? latest.ALTITUDE.toFixed(1) : '—'} m`}
        />
        <TelemetryCard
          label="Descent Rate"
          value={latest ? latest._descentRate.toFixed(1) : '—'}
          unit="m/s"
          subtext="Spec: 3–5 m/s (C13)"
          tone={descentInSpec ? 'good' : 'default'}
        />
        <TelemetryCard
          label="CMD Echo / Cnt"
          value={latest ? latest.CMD_ECHO : '—'}
          subtext={`Commands RX: ${latest ? latest.COMMAND_COUNT : 0}`}
          tone="accent"
        />
        <TelemetryCard
          label="Science Exp"
          value={latest?.SCIENCE_EXP || '—'}
          subtext="Bonus Payload Field"
        />
      </div>

      {/* Row 1: Altitude, Temperature, Solar Panels (GS4) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <TelemetryChart
          title="PocketQube Altitude"
          unit="m"
          badgeText="GS4 · Baro + GNSS"
          darkTheme={darkTheme}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[
            { label: 'Baro', color: '#1D4ED8', data: altSeries, decimals: 1 },
            { label: 'GNSS', color: '#0D9488', data: gnssAltAglSeries, decimals: 1 },
          ]}
        />
        <TelemetryChart
          title="PocketQube Temperature"
          unit="°C"
          badgeText="GS4"
          darkTheme={darkTheme}
          windowSeconds={windowSeconds}
          series={[{ label: 'Temp', color: '#DC2626', data: tempSeries, decimals: 1 }]}
        />
        <TelemetryChart
          title="Solar Panel Voltages"
          unit="V"
          badgeText="GS4 · SOLAR_1/2"
          darkTheme={darkTheme}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[
            { label: 'SOL_1', color: '#D97706', data: solar1Series, decimals: 2 },
            { label: 'SOL_2', color: '#059669', data: solar2Series, decimals: 2 },
          ]}
        />
      </div>

      {/* Row 2: Battery Voltage, Battery Current, 3-Axis Orientation Plot (GS4) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <TelemetryChart
          title="Battery Voltage"
          unit="V"
          badgeText="GS4"
          darkTheme={darkTheme}
          windowSeconds={windowSeconds}
          series={[{ label: 'Volt', color: '#047857', data: voltSeries, decimals: 2 }]}
        />
        <TelemetryChart
          title="Battery Current"
          unit="mA"
          badgeText="GS4"
          darkTheme={darkTheme}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[{ label: 'Curr', color: '#7C3AED', data: currSeries, decimals: 0 }]}
        />
        <TelemetryChart
          title="Orientation (3-Axis)"
          unit="°"
          badgeText="GS4 · R/P/Y"
          darkTheme={darkTheme}
          windowSeconds={windowSeconds}
          series={[
            { label: 'Roll', color: '#DC2626', data: rollSeries, decimals: 1 },
            { label: 'Pitch', color: '#059669', data: pitchSeries, decimals: 1 },
            { label: 'Yaw', color: '#1D4ED8', data: yawSeries, decimals: 1 },
          ]}
        />
      </div>

      {/* Row 3: 3D Attitude Visualizer + GPS Ground Track (GS4/GS5) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AttitudeVisualizer
          roll={latest?._roll ?? 0}
          pitch={latest?._pitch ?? 0}
          yaw={latest?._yaw ?? 0}
          stabilization={latest?.IMAGE_STABILIZATION ?? '—'}
          darkTheme={darkTheme}
        />
        <GpsTrackChart packets={packets} darkTheme={darkTheme} />
      </div>

      {/* Raw IMU & Magnetometer Telemetry Strip (PQ28–PQ30) */}
      <div className="gs-panel p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="gs-panel-alt p-3">
          <div className="text-[12px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">
            Gyro Rotation Rate (deg/s · 0.1)
          </div>
          <div className="mt-1 font-mono-num text-[16px] font-extrabold text-[var(--gs-ink)] flex justify-between">
            <span>X: {latest ? latest.ROT_RATE_X.toFixed(1) : '—'}</span>
            <span>Y: {latest ? latest.ROT_RATE_Y.toFixed(1) : '—'}</span>
            <span>Z: {latest ? latest.ROT_RATE_Z.toFixed(1) : '—'}</span>
          </div>
        </div>
        <div className="gs-panel-alt p-3">
          <div className="text-[12px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">
            Accelerometer (m/s² · 0.001)
          </div>
          <div className="mt-1 font-mono-num text-[16px] font-extrabold text-[var(--gs-ink)] flex justify-between">
            <span>X: {latest ? latest.ACCEL_X.toFixed(3) : '—'}</span>
            <span>Y: {latest ? latest.ACCEL_Y.toFixed(3) : '—'}</span>
            <span>Z: {latest ? latest.ACCEL_Z.toFixed(3) : '—'}</span>
          </div>
        </div>
        <div className="gs-panel-alt p-3">
          <div className="text-[12px] font-extrabold uppercase text-[var(--gs-ink-subtle)]">
            Magnetometer (mG · 1 mG)
          </div>
          <div className="mt-1 font-mono-num text-[16px] font-extrabold text-[var(--gs-ink)] flex justify-between">
            <span>X: {latest ? Math.round(latest.MAG_X) : '—'}</span>
            <span>Y: {latest ? Math.round(latest.MAG_Y) : '—'}</span>
            <span>Z: {latest ? Math.round(latest.MAG_Z) : '—'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
