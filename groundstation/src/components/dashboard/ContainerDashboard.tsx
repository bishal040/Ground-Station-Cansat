import React, { useMemo } from 'react';
import { ContainerFlightState, ContainerTelemetry } from '../../types/telemetry';
import { formatHexMech } from '../../services/csvExporter';
import { TelemetryChart } from '../charts/TelemetryChart';
import { TelemetryCard } from './TelemetryCard';
import { CheckCircle2, Circle, Radio } from 'lucide-react';

interface ContainerDashboardProps {
  packets: ContainerTelemetry[];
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

const FLIGHT_STATES: ContainerFlightState[] = [
  'LAUNCH_PAD',
  'ASCENT',
  'APOGEE',
  'PQ_RELEASE',
];

export const ContainerDashboard: React.FC<ContainerDashboardProps> = ({
  packets,
  rxRateHz,
  darkTheme,
  windowSeconds,
  emaSmoothing = false,
}) => {
  const latest = packets.length > 0 ? packets[packets.length - 1] : null;
  const activeStateIdx = latest ? FLIGHT_STATES.indexOf(latest.STATE) : -1;

  const altSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p.ALTITUDE })), emaSmoothing),
    [packets, emaSmoothing]
  );
  const tempSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p.TEMPERATURE })), emaSmoothing),
    [packets, emaSmoothing]
  );
  const currSeries = useMemo(
    () => applyEma(packets.map((p) => ({ t: p.MISSION_TIME, v: p.BATT_I })), emaSmoothing),
    [packets, emaSmoothing]
  );

  const mechDeployActive = latest ? (latest.MECH_STATE & 0x01) !== 0 : false;
  const mechPqReleased = latest ? (latest.MECH_STATE & 0x02) !== 0 : false;

  const descentInSpec =
    latest && latest.STATE === 'PQ_RELEASE' && latest._descentRate >= 7 && latest._descentRate <= 13;

  const packetLoss =
    latest && latest.PACKET_COUNT > 0
      ? Math.max(0, ((latest.PACKET_COUNT - latest._gsRxCount) / latest.PACKET_COUNT) * 100)
      : 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Container Header + Flight State Progression */}
      <div className="gs-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--gs-accent-bg)] text-[var(--gs-accent)] flex items-center justify-center shrink-0">
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[19px] font-extrabold tracking-tight text-[var(--gs-ink)]">
                Container Telemetry ({latest?.ID ?? 'Awaiting ID'})
              </h2>
              <span
                className={`text-[12px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                  latest?.MODE === 'S'
                    ? 'bg-[var(--gs-warn-bg)] text-[var(--gs-warn)] border-amber-600/50'
                    : 'bg-[var(--gs-good-bg)] text-[var(--gs-good)] border-emerald-600/50'
                }`}
              >
                MODE: {latest ? (latest.MODE === 'S' ? 'SIMULATION (S)' : 'FLIGHT (F)') : '—'}
              </span>
            </div>
            <p className="text-[13px] font-semibold text-[var(--gs-ink-muted)]">
              4 Hz Nominal → 1 Hz (+5s Post-Release) · Target Descent: 10 ± 3 m/s (CTR5)
            </p>
          </div>
        </div>

        {/* State Stepper */}
        <div className="flex flex-wrap items-center gap-1.5">
          {FLIGHT_STATES.map((st, idx) => {
            const isCurrent = idx === activeStateIdx;
            const isPast = idx < activeStateIdx;
            return (
              <div
                key={st}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-[1.5px] text-[13px] font-extrabold font-mono-num ${
                  isCurrent
                    ? 'bg-blue-700 text-white border-blue-800 shadow-sm'
                    : isPast
                    ? 'bg-[var(--gs-good-bg)] text-[var(--gs-good)] border-emerald-600/50'
                    : 'bg-[var(--gs-surface-alt)] text-[var(--gs-ink-subtle)] border-[var(--gs-border)]'
                }`}
              >
                {isPast ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Circle className="w-3.5 h-3.5" />
                )}
                {st}
              </div>
            );
          })}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <TelemetryCard
          label="Mission Time"
          value={latest ? latest.MISSION_TIME.toFixed(2) : '0.00'}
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
          label="Battery Voltage"
          value={latest ? latest.BATT_V.toFixed(2) : '—'}
          unit="V"
          subtext={`Curr: ${latest ? Math.round(latest.BATT_I) : '—'} mA`}
          tone={latest && latest.BATT_V < 7.4 ? 'danger' : 'good'}
        />
        <TelemetryCard
          label="Descent Rate"
          value={latest ? latest._descentRate.toFixed(1) : '0.0'}
          unit="m/s"
          subtext="Spec: 10 ± 3 m/s"
          tone={descentInSpec ? 'good' : 'default'}
        />
        <TelemetryCard
          label="CMD Echo / Cnt"
          value={latest ? latest.CMD_ECHO : '—'}
          subtext={`Commands RX: ${latest ? latest.COMMAND_COUNT : 0}`}
          tone="accent"
        />
      </div>

      {/* Mechanism State Bar (CTR22) */}
      <div className="gs-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-[13px] font-extrabold uppercase tracking-wider text-[var(--gs-ink-subtle)]">
            Container MECH_STATE:
          </span>
          <span className="font-mono-num text-[17px] font-extrabold px-2.5 py-0.5 rounded bg-[var(--gs-surface-alt)] border border-[var(--gs-border)] text-[var(--gs-ink)]">
            {latest ? formatHexMech(latest.MECH_STATE) : '0x00'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`flex items-center gap-2 px-3 py-1 rounded-lg border-[1.5px] text-[14px] font-bold ${
              mechDeployActive
                ? 'bg-[var(--gs-good-bg)] text-[var(--gs-good)] border-emerald-600/60'
                : 'bg-[var(--gs-surface-alt)] text-[var(--gs-ink-muted)] border-[var(--gs-border)]'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                mechDeployActive ? 'bg-emerald-600' : 'bg-slate-400'
              }`}
            />
            Bit 0: Deployment Mech — {mechDeployActive ? 'ACTIVATED' : 'STOWED'}
          </div>

          <div
            className={`flex items-center gap-2 px-3 py-1 rounded-lg border-[1.5px] text-[14px] font-bold ${
              mechPqReleased
                ? 'bg-[var(--gs-good-bg)] text-[var(--gs-good)] border-emerald-600/60'
                : 'bg-[var(--gs-surface-alt)] text-[var(--gs-ink-muted)] border-[var(--gs-border)]'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                mechPqReleased ? 'bg-emerald-600' : 'bg-slate-400'
              }`}
            />
            Bit 1: PocketQube — {mechPqReleased ? 'RELEASED' : 'CAPTURED'}
          </div>
        </div>
      </div>

      {/* Required Container Real-Time Plots (GS2, GS3): Altitude, Temperature, Battery Current */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <TelemetryChart
          title="Container Altitude"
          unit="m"
          badgeText="GS2"
          darkTheme={darkTheme}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[
            { label: 'Altitude', color: '#1D4ED8', data: altSeries, decimals: 1 },
          ]}
        />
        <TelemetryChart
          title="Container Temperature"
          unit="°C"
          badgeText="GS2"
          darkTheme={darkTheme}
          windowSeconds={windowSeconds}
          series={[
            { label: 'Temp', color: '#DC2626', data: tempSeries, decimals: 1 },
          ]}
        />
        <TelemetryChart
          title="Container Battery Current"
          unit="mA"
          badgeText="GS2"
          darkTheme={darkTheme}
          windowSeconds={windowSeconds}
          yMinFixed={0}
          series={[
            { label: 'Current', color: '#047857', data: currSeries, decimals: 0 },
          ]}
        />
      </div>
    </div>
  );
};
