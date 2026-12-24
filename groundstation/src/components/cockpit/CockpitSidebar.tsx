import React, { useState } from 'react';
import {
  CommandTarget,
  ContainerTelemetry,
  PocketQubeTelemetry,
  RadioConfig,
} from '../../types/telemetry';
import { formatHexMech } from '../../services/csvExporter';
import { Send, ShieldAlert, Clock, RotateCw, RotateCcw } from 'lucide-react';

interface CockpitSidebarProps {
  teamId: string;
  latestC: ContainerTelemetry | null;
  latestP: PocketQubeTelemetry | null;
  cStale: boolean;
  pStale: boolean;
  radioConfig: RadioConfig;
  onSendCommand: (target: CommandTarget, command: string) => void;
}

function isBroadcastMac(mac: string): boolean {
  return mac.trim().toUpperCase().replace(/[^0-9A-F]/g, '') === 'FFFFFFFFFFFF';
}

export const CockpitSidebar: React.FC<CockpitSidebarProps> = ({
  teamId,
  latestC,
  latestP,
  cStale,
  pStale,
  radioConfig,
  onSendCommand,
}) => {
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [camAngle, setCamAngle] = useState<number>(45);
  const [customTarget, setCustomTarget] = useState<CommandTarget>('CONTAINER');
  const [customCmd, setCustomCmd] = useState<string>('');

  const handleGuardedAction = (
    key: string,
    target: CommandTarget,
    command: string
  ) => {
    if (confirmKey === key) {
      onSendCommand(target, command);
      setConfirmKey(null);
    } else {
      setConfirmKey(key);
      window.setTimeout(() => {
        setConfirmKey((prev) => (prev === key ? null : prev));
      }, 4000);
    }
  };

  const handleSyncUtc = () => {
    const utc = new Date().toISOString().substring(11, 19);
    onSendCommand('CONTAINER', `SET_TIME_${utc}`);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCmd.trim()) return;
    onSendCommand(customTarget, customCmd.trim().toUpperCase().replace(/,/g, '_'));
    setCustomCmd('');
  };

  const cLanded = latestC !== null && latestC.STATE === 'PQ_RELEASE' && latestC.ALTITUDE <= 1.0;
  const cDescending = latestC !== null && latestC.STATE === 'PQ_RELEASE' && !cLanded;
  const cRateOk = latestC !== null && latestC._descentRate >= 7 && latestC._descentRate <= 13;

  const pDescending = latestP !== null && latestP.ALTITUDE > 1.0;
  const pRateOk = latestP !== null && latestP._descentRate >= 3 && latestP._descentRate <= 5;

  const bitSol1 = latestP !== null && (latestP.MECH_STATE & 0x01) !== 0;
  const bitSol2 = latestP !== null && (latestP.MECH_STATE & 0x02) !== 0;
  const bitBoom = latestP !== null && (latestP.MECH_STATE & 0x04) !== 0;
  const bitCam = latestP !== null && (latestP.MECH_STATE & 0x08) !== 0;
  const bitRel = latestC !== null && (latestC.MECH_STATE & 0x02) !== 0;
  const solarOverdue =
    latestP !== null && latestP.MISSION_TIME >= 6.0 && (!bitSol1 || !bitSol2);
  const broadcastViolation =
    isBroadcastMac(radioConfig.gsMac) ||
    isBroadcastMac(radioConfig.containerMac) ||
    isBroadcastMac(radioConfig.pqMac);

  type TileTone = 'green' | 'red' | 'slate';
  const iasTiles: { val: string; code: string; tone: TileTone; title: string }[] = [
    {
      val: !latestC ? '—' : cStale && !cLanded ? '!' : 'OK',
      code: 'C-RF',
      tone: !latestC ? 'slate' : cStale && !cLanded ? 'red' : 'green',
      title: 'Container RF Link',
    },
    {
      val: !latestP ? 'OFF' : pStale ? '!' : '4Hz',
      code: 'P-RF',
      tone: !latestP ? 'slate' : pStale ? 'red' : 'green',
      title: 'PocketQube RF Link',
    },
    {
      val: !cDescending ? (cLanded ? 'GND' : '—') : cRateOk ? 'OK' : 'ERR',
      code: 'CTR5',
      tone: !cDescending ? 'slate' : cRateOk ? 'green' : 'red',
      title: 'Container Descent 10 ± 3 m/s',
    },
    {
      val: !pDescending ? (latestP ? 'GND' : '—') : pRateOk ? 'OK' : 'ERR',
      code: 'C13',
      tone: !pDescending ? 'slate' : pRateOk ? 'green' : 'red',
      title: 'PocketQube Descent 3–5 m/s',
    },
    {
      val: bitRel ? '1' : '0',
      code: 'REL',
      tone: bitRel ? 'green' : 'slate',
      title: 'Container MECH Bit 1: PQ Released',
    },
    {
      val: bitSol1 && bitSol2 ? '11' : solarOverdue ? '!' : `${bitSol1 ? 1 : 0}${bitSol2 ? 1 : 0}`,
      code: 'SOL',
      tone: bitSol1 && bitSol2 ? 'green' : solarOverdue ? 'red' : 'slate',
      title: 'PQ MECH Bits 0–1: Solar Panels 1 & 2 (+5s)',
    },
    {
      val: bitBoom ? '1' : '0',
      code: 'BOOM',
      tone: bitBoom ? 'green' : 'slate',
      title: 'PQ MECH Bit 2: Boom Deployed',
    },
    {
      val: broadcastViolation ? 'X6!' : bitCam ? 'REC' : '0',
      code: broadcastViolation ? 'MAC' : 'CAM',
      tone: broadcastViolation ? 'red' : bitCam ? 'green' : 'slate',
      title: broadcastViolation
        ? 'X6 Broadcast MAC Violation!'
        : 'PQ MECH Bit 3: Camera Recording',
    },
  ];

  const tileColor: Record<TileTone, string> = {
    green: 'bg-[#059669] text-white border-[#047857]',
    red: 'bg-[#DC2626] text-white border-[#991B1B]',
    slate: 'bg-[#4B5563] text-white border-[#374151]',
  };

  return (
    <aside className="w-full xl:w-[325px] shrink-0 xl:h-full flex flex-col gap-1.5 min-h-0 xl:overflow-y-auto">
      {/* 1. Compact Telemetry GroupBox */}
      <section className="gs-panel px-2.5 py-2 shrink-0">
        <div className="flex items-center justify-between border-b border-[var(--gs-border)] pb-1 mb-1">
          <h2 className="text-[14px] font-extrabold text-[var(--gs-ink)]">Telemetry</h2>
          <span className="font-mono-num text-[13px] font-extrabold">
            <span className="text-blue-700">{teamId}C</span>
            <span className="text-[var(--gs-ink-subtle)]"> / </span>
            <span className="text-emerald-700">{teamId}P</span>
          </span>
        </div>

        <table className="w-full border-collapse text-[13.5px]">
          <tbody className="divide-y divide-[var(--gs-border)]/60 font-mono-num font-extrabold text-[var(--gs-ink)]">
            <tr>
              <td className="py-0.5 font-sans text-[12.5px] font-bold text-[var(--gs-ink-muted)]">Alt / Desc</td>
              <td className="py-0.5 text-right">
                {latestC ? `${latestC.ALTITUDE.toFixed(0)}m · ${latestC._descentRate.toFixed(1)}` : '—'}
              </td>
              <td className="py-0.5 text-right">
                {latestP ? `${latestP.ALTITUDE.toFixed(0)}m · ${latestP._descentRate.toFixed(1)}` : '—'}
              </td>
            </tr>
            <tr>
              <td className="py-0.5 font-sans text-[12.5px] font-bold text-[var(--gs-ink-muted)]">Press / Temp</td>
              <td className="py-0.5 text-right">
                {latestC ? `${(latestC.PRESSURE / 1000).toFixed(1)}k · ${latestC.TEMPERATURE.toFixed(0)}°` : '—'}
              </td>
              <td className="py-0.5 text-right">
                {latestP ? `${(latestP.PRESSURE / 1000).toFixed(1)}k · ${latestP.TEMPERATURE.toFixed(0)}°` : '—'}
              </td>
            </tr>
            <tr>
              <td className="py-0.5 font-sans text-[12.5px] font-bold text-[var(--gs-ink-muted)]">Batt V / I</td>
              <td className="py-0.5 text-right">
                {latestC ? `${latestC.BATT_V.toFixed(1)}V · ${Math.round(latestC.BATT_I)}` : '—'}
              </td>
              <td className="py-0.5 text-right">
                {latestP ? `${latestP.VOLTAGE.toFixed(1)}V · ${Math.round(latestP.CURRENT)}` : '—'}
              </td>
            </tr>
            <tr>
              <td className="py-0.5 font-sans text-[12.5px] font-bold text-[var(--gs-ink-muted)]">MECH / Mode</td>
              <td className="py-0.5 text-right">
                {latestC ? `${formatHexMech(latestC.MECH_STATE)}·${latestC.MODE}` : '—'}
              </td>
              <td className="py-0.5 text-right">
                {latestP ? `${formatHexMech(latestP.MECH_STATE)}·${latestP.MODE}` : '—'}
              </td>
            </tr>
            <tr>
              <td className="py-0.5 font-sans text-[12.5px] font-bold text-[var(--gs-ink-muted)]">CMD Echo</td>
              <td className="py-0.5 text-right text-[12px] truncate max-w-[92px]" title={latestC?.CMD_ECHO}>
                {latestC ? latestC.CMD_ECHO : '—'}
              </td>
              <td className="py-0.5 text-right text-[12px] truncate max-w-[92px]" title={latestP?.CMD_ECHO}>
                {latestP ? latestP.CMD_ECHO : '—'}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* 2. Compact IAS System & MECH Status Bits */}
      <section className="gs-panel px-2.5 py-2 shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="text-[14px] font-extrabold text-[var(--gs-ink)]">
            Status & MECH Bits
          </h2>
          <span className="font-mono-num text-[12px] font-extrabold text-[var(--gs-ink-subtle)]">
            CMD C:{latestC?.COMMAND_COUNT ?? 0} P:{latestP?.COMMAND_COUNT ?? 0}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {iasTiles.map((tile) => (
            <div
              key={tile.code}
              title={tile.title}
              className={`rounded border py-1 px-0.5 text-center leading-none font-mono-num ${tileColor[tile.tone]}`}
            >
              <div className="text-[13px] font-extrabold">{tile.val}</div>
              <div className="text-[10.5px] font-extrabold opacity-95 mt-0.5">{tile.code}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Diganta Commands GroupBox (Fits tightly without scroll) */}
      <section className="gs-panel px-2.5 py-2 flex-1 min-h-0 flex flex-col justify-between gap-1.5">
        <div className="flex items-center justify-between border-b border-[var(--gs-border)] pb-1">
          <h2 className="text-[14px] font-extrabold text-[var(--gs-ink)]">Commands</h2>
          <span className="font-mono-num text-[12px] font-extrabold text-[var(--gs-accent)]">
            UNICAST {teamId}C/P
          </span>
        </div>

        {/* Prominent Red Guarded Release Button (Diganta EPDM style) */}
        <button
          onClick={() => handleGuardedAction('RELEASE', 'CONTAINER', 'MEC_RELEASE')}
          className="diganta-btn-danger !text-[14px] w-full py-2 px-2 flex items-center justify-center gap-1.5"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          {confirmKey === 'RELEASE' ? 'CONFIRM RELEASE PQ?' : 'RELEASE PQ (MEC)'}
        </button>

        {/* 2-Column Tactile Command Grid */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => onSendCommand('CONTAINER', 'CAL')}
            className="diganta-btn-primary !text-[13px] py-1 px-1.5"
          >
            CAL (C)
          </button>
          <button
            onClick={() => handleGuardedAction('ARM', 'CONTAINER', 'ARM')}
            className={`!text-[13px] py-1 px-1.5 ${
              confirmKey === 'ARM' ? 'diganta-btn-danger' : 'diganta-btn-warn'
            }`}
          >
            {confirmKey === 'ARM' ? 'CONFIRM ARM?' : 'ARM (C)'}
          </button>

          <button
            onClick={handleSyncUtc}
            className="diganta-btn !text-[13px] py-1 px-1.5 flex items-center justify-center gap-1"
          >
            <Clock className="w-3.5 h-3.5 text-blue-700" />
            SET UTC
          </button>
          <button
            onClick={() => onSendCommand('CONTAINER', 'MEC_DEPLOY')}
            className="diganta-btn !text-[13px] py-1 px-1.5"
          >
            MEC DEPLOY
          </button>

          <button
            onClick={() => onSendCommand('POCKETQUBE', 'MEC_BOOM')}
            className="diganta-btn-success !text-[13px] py-1 px-1.5"
          >
            DEPLOY BOOM
          </button>
          <button
            onClick={() => onSendCommand('POCKETQUBE', bitCam ? 'VIDEO_OFF' : 'VIDEO_ON')}
            className="diganta-btn !text-[13px] py-1 px-1.5"
          >
            {bitCam ? 'VIDEO OFF' : 'VIDEO ON'}
          </button>

          <button
            onClick={() => onSendCommand('POCKETQUBE', 'MEC_SOLAR1')}
            className="diganta-btn !text-[13px] py-1 px-1.5"
          >
            SOLAR 1
          </button>
          <button
            onClick={() => onSendCommand('POCKETQUBE', 'MEC_SOLAR2')}
            className="diganta-btn !text-[13px] py-1 px-1.5"
          >
            SOLAR 2
          </button>
        </div>

        {/* PQ17/PQ18 Camera Rotation Row */}
        <div className="gs-panel-alt p-1.5 flex items-center gap-1">
          <input
            type="number"
            min={1}
            max={360}
            value={camAngle}
            onChange={(e) => setCamAngle(Number(e.target.value) || 0)}
            aria-label="Camera rotation degrees"
            className="w-14 px-1.5 py-0.5 rounded border border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[13px] font-extrabold text-[var(--gs-ink)]"
          />
          <button
            onClick={() => onSendCommand('POCKETQUBE', `ROTATE_CAM_-${Math.abs(camAngle)}`)}
            className="diganta-btn !text-[13px] flex-1 py-0.5 px-1.5 flex items-center justify-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            -{Math.abs(camAngle)}°
          </button>
          <button
            onClick={() => onSendCommand('POCKETQUBE', `ROTATE_CAM_+${Math.abs(camAngle)}`)}
            className="diganta-btn-primary !text-[13px] flex-1 py-0.5 px-1.5 flex items-center justify-center gap-1"
          >
            <RotateCw className="w-3.5 h-3.5" />
            +{Math.abs(camAngle)}°
          </button>
        </div>

        {/* Manual Unicast Command Bar */}
        <form onSubmit={handleCustomSubmit} className="flex items-center gap-1">
          <select
            value={customTarget}
            onChange={(e) => setCustomTarget(e.target.value as CommandTarget)}
            aria-label="Command target node"
            className="px-1.5 py-1 rounded border border-[var(--gs-border-strong)] bg-[var(--gs-surface-alt)] font-mono-num text-[13px] font-extrabold text-[var(--gs-ink)]"
          >
            <option value="CONTAINER">C</option>
            <option value="POCKETQUBE">P</option>
            <option value="BOTH">C+P</option>
          </select>
          <input
            type="text"
            value={customCmd}
            onChange={(e) => setCustomCmd(e.target.value)}
            placeholder="Custom CMD..."
            className="flex-1 min-w-0 px-2 py-1 rounded border border-[var(--gs-border-strong)] bg-[var(--gs-surface)] font-mono-num text-[13px] font-bold text-[var(--gs-ink)]"
          />
          <button
            type="submit"
            className="diganta-btn-primary !text-[13px] px-2.5 py-1 flex items-center"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </section>
    </aside>
  );
};
