import React from 'react';
import { ContainerTelemetry, PocketQubeTelemetry, RadioConfig } from '../../types/telemetry';
import { ShieldCheck, AlertTriangle, Radio, Activity } from 'lucide-react';

interface MissionAlarmStripProps {
  latestC: ContainerTelemetry | null;
  latestP: PocketQubeTelemetry | null;
  cStale: boolean;
  pStale: boolean;
  radioConfig: RadioConfig;
}

type AlarmTone = 'ok' | 'warn' | 'alarm' | 'idle';

interface AlarmTile {
  code: string;
  label: string;
  status: string;
  tone: AlarmTone;
}

function isBroadcastMac(mac: string): boolean {
  return mac.trim().toUpperCase().replace(/[^0-9A-F]/g, '') === 'FFFFFFFFFFFF';
}

export const MissionAlarmStrip: React.FC<MissionAlarmStripProps> = ({
  latestC,
  latestP,
  cStale,
  pStale,
  radioConfig,
}) => {
  const cLanded = latestC !== null && latestC.STATE === 'PQ_RELEASE' && latestC.ALTITUDE <= 1.0;

  const linkCTile: AlarmTile = !latestC
    ? { code: 'LINK-C', label: 'Container RF', status: 'WAITING', tone: 'idle' }
    : cLanded
    ? { code: 'LINK-C', label: 'Container RF', status: 'LANDED', tone: 'ok' }
    : cStale
    ? { code: 'LINK-C', label: 'Container RF', status: 'STALE >3s', tone: 'alarm' }
    : { code: 'LINK-C', label: 'Container RF', status: 'NOMINAL', tone: 'ok' };

  const linkPTile: AlarmTile = !latestP
    ? { code: 'LINK-P', label: 'PocketQube RF', status: 'STOWED', tone: 'idle' }
    : pStale
    ? { code: 'LINK-P', label: 'PocketQube RF', status: 'STALE >3s', tone: 'alarm' }
    : { code: 'LINK-P', label: 'PocketQube RF', status: '4 Hz LOCK', tone: 'ok' };

  // CTR5 / C2: Container descent rate 10 ± 3 m/s
  const cDescending = latestC !== null && latestC.STATE === 'PQ_RELEASE' && !cLanded;
  const cRateOk = latestC !== null && latestC._descentRate >= 7 && latestC._descentRate <= 13;
  const ctrDescentTile: AlarmTile = !cDescending
    ? { code: 'CTR5', label: 'C Descent', status: cLanded ? 'GROUND' : 'STANDBY', tone: 'idle' }
    : cRateOk
    ? { code: 'CTR5', label: 'C Descent', status: `${latestC!._descentRate.toFixed(1)} m/s`, tone: 'ok' }
    : { code: 'CTR5', label: 'C Descent', status: `${latestC!._descentRate.toFixed(1)} m/s`, tone: 'alarm' };

  // C13: PocketQube descent rate 3–5 m/s
  const pDescending = latestP !== null && latestP.ALTITUDE > 1.0;
  const pRateOk = latestP !== null && latestP._descentRate >= 3 && latestP._descentRate <= 5;
  const pqDescentTile: AlarmTile = !pDescending
    ? { code: 'C13', label: 'PQ Descent', status: latestP ? 'GROUND' : 'STOWED', tone: 'idle' }
    : pRateOk
    ? { code: 'C13', label: 'PQ Descent', status: `${latestP!._descentRate.toFixed(1)} m/s`, tone: 'ok' }
    : { code: 'C13', label: 'PQ Descent', status: `${latestP!._descentRate.toFixed(1)} m/s`, tone: 'alarm' };

  // C6: Solar panels deploy 5s after PQ power-up
  const solarDeployed = latestP !== null && (latestP.MECH_STATE & 0x03) === 0x03;
  const solarOverdue = latestP !== null && latestP.MISSION_TIME >= 6.0 && !solarDeployed;
  const solarTile: AlarmTile = !latestP
    ? { code: 'C6', label: 'Solar +5s', status: 'STOWED', tone: 'idle' }
    : solarDeployed
    ? { code: 'C6', label: 'Solar +5s', status: 'DEPLOYED', tone: 'ok' }
    : solarOverdue
    ? { code: 'C6', label: 'Solar +5s', status: 'NOT DEPLOYED', tone: 'alarm' }
    : { code: 'C6', label: 'Solar +5s', status: `T+${latestP.MISSION_TIME.toFixed(0)}s`, tone: 'warn' };

  // X6: Unicast MAC check
  const broadcastViolation =
    isBroadcastMac(radioConfig.gsMac) ||
    isBroadcastMac(radioConfig.containerMac) ||
    isBroadcastMac(radioConfig.pqMac);
  const macTile: AlarmTile = broadcastViolation
    ? { code: 'X6', label: 'MAC Policy', status: 'BROADCAST!', tone: 'alarm' }
    : { code: 'X6', label: 'MAC Policy', status: 'UNICAST OK', tone: 'ok' };

  const tiles = [linkCTile, linkPTile, ctrDescentTile, pqDescentTile, solarTile, macTile];

  const toneClasses: Record<AlarmTone, string> = {
    ok: 'bg-[var(--gs-good-bg)] border-emerald-600/70 text-[var(--gs-good)]',
    warn: 'bg-[var(--gs-warn-bg)] border-amber-600/70 text-[var(--gs-warn)]',
    alarm: 'bg-red-700 border-red-900 text-white',
    idle: 'bg-[var(--gs-surface-alt)] border-[var(--gs-border)] text-[var(--gs-ink-muted)]',
  };

  return (
    <div className="gs-panel p-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
      <div className="flex items-center gap-1.5 px-2 shrink-0">
        <Activity className="w-4 h-4 text-blue-700" />
        <span className="text-[12px] font-extrabold uppercase tracking-wider text-[var(--gs-ink)]">
          Mission Alarms
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 flex-1">
        {tiles.map((t) => (
          <div
            key={t.code}
            className={`rounded-lg border-[1.5px] px-2.5 py-1.5 flex items-center justify-between gap-2 ${toneClasses[t.tone]}`}
          >
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase opacity-80 leading-none">
                {t.code} · {t.label}
              </div>
              <div className="font-mono-num text-[13px] font-extrabold truncate mt-0.5">
                {t.status}
              </div>
            </div>
            {t.tone === 'alarm' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : t.tone === 'ok' ? (
              <ShieldCheck className="w-4 h-4 shrink-0" />
            ) : (
              <Radio className="w-3.5 h-3.5 shrink-0 opacity-60" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
